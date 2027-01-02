import { webLink } from "~~/composables/usePlaylistFile"

export interface FoundStation { name: string; url: string; info: string; votes: number }
type Ask = (params: Record<string, string>) => Promise<any[]>

const SERVERS = ["de1", "fi1", "de2", "nl1", "at1", "all"].map((name) => `https://${name}.api.radio-browser.info`)
// In almost every name, so they don't help to find anything
const COMMON = ["radio", "fm", "am", "station", "stations", "the", "and", "in", "from", "of", "music"]
// Short names people use for a country
const COUNTRY_WORDS: Record<string, string> = {
  tt: "TT", trini: "TT", tobago: "TT", uk: "GB", england: "GB", britain: "GB", scotland: "GB", usa: "US", america: "US", holland: "NL",
}

const plain = (text: any) => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()

let goodServer: string | undefined
const askServer = async (server: string, params: Record<string, string>) => {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 12000)
  try {
    const query = new URLSearchParams({ hidebroken: "true", limit: "1000", order: "votes", reverse: "true", ...params })
    const res = await fetch(`${server}/json/stations/search?${query}`, { signal: stop.signal })
    if (!res.ok) throw new Error(String(res.status))
    const list = await res.json()
    return Array.isArray(list) ? list : []
  } finally {
    clearTimeout(timer)
  }
}
const askDirectory: Ask = async (params) => {
  let failure
  for (const server of goodServer ? [goodServer, ...SERVERS.filter((s) => s !== goodServer)] : SERVERS) {
    try {
      const list = await askServer(server, params)
      goodServer = server
      return list
    } catch (error) {
      failure = error
    }
  }
  throw failure
}

// Countries whose English name has this text at the start of a word, such as "trinidad"
const countryCodes = (text: string): string[] => {
  const codes = new Set<string>(COUNTRY_WORDS[text] ? [COUNTRY_WORDS[text]] : [])
  if (text.length < 4) return [...codes]
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" })
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
  for (const a of letters) for (const b of letters) {
    const name = names.of(a + b)
    if (name && ` ${plain(name)}`.includes(` ${text}`)) codes.add(a + b)
  }
  return [...codes].slice(0, 5)
}

// Looks for the words in names, styles, countries, regions and languages, in any order.
// "complete" is false if no station has all the words, and these are only the closest ones.
export const searchStations = async (text: string, ask: Ask = askDirectory): Promise<{ stations: FoundStation[]; complete: boolean }> => {
  const typed = [...new Set(text.toLowerCase().split(/[\s,;]+/).filter((w) => plain(w)))].slice(0, 6)
  const useful = typed.filter((w) => !COMMON.includes(plain(w)))
  const words = useful.length ? useful : typed
  if (!words.length) return { stations: [], complete: true }

  const phrase = words.join(" ")
  const codes = new Map(words.map((w) => [w, countryCodes(plain(w))]))
  const phraseCodes = words.length > 1 ? countryCodes(plain(phrase)) : []
  const asks: Record<string, string>[] = [...new Set([phrase, ...words])].flatMap((w) => [{ name: w }, { tag: w }, { state: w }, { language: w }])
  for (const code of new Set([...phraseCodes, ...[...codes.values()].flat()])) asks.push({ countrycode: code })

  // the first one finds a server that answers, then the rest go at once
  const first = await ask(asks[0]).catch((error) => error)
  if (!Array.isArray(first)) throw first
  const rest = await Promise.allSettled(asks.slice(1).map(ask))
  const lists = [first, ...rest.map((r) => (r.status === "fulfilled" ? r.value : []))]

  const found = new Map<string, { station: FoundStation; score: number; hits: number }>()
  for (const x of lists.flat()) {
    const url = webLink(x?.url_resolved) || webLink(x?.url)
    const name = String(x?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 200)
    if (!url || !name || found.has(url)) continue

    const title = plain(name)
    const about = plain([x.name, x.tags, x.country, x.state, x.language].join(" "))
    const has = (w: string) => about.includes(plain(w)) || codes.get(w)!.includes(x.countrycode)
    const hits = phraseCodes.includes(x.countrycode) ? words.length : words.filter(has).length
    const score = (title === plain(text) ? 4 : 0) + (title.includes(plain(phrase)) ? 2 : 0) + (words.every((w) => title.includes(plain(w))) ? 1 : 0)
    const info = [x.country, x.codec && x.codec !== "UNKNOWN" && x.codec, x.bitrate > 0 && `${x.bitrate} kbps`].filter(Boolean).join(" · ")
    found.set(url, { station: { name, url, info, votes: Number(x.votes) || 0 }, score, hits })
  }

  const all = [...found.values()]
  const most = Math.max(0, ...all.map((f) => f.hits))
  return {
    complete: most === words.length,
    stations: most ? all.filter((f) => f.hits === most).sort((a, b) => b.score - a.score || b.station.votes - a.station.votes).map((f) => f.station) : [],
  }
}
