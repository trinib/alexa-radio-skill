// Reading and writing station lists. An entry is one station with the channel it belongs to.
export interface Entry { channel: string; name: string; url: string; nicknames?: string[]; channelNicknames?: string[]; shuffle?: boolean }

const clean = (text: any) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 200)
const sameName = (a: string, b: string) => clean(a).toLowerCase() === clean(b).toLowerCase()

export const toNicknames = (text: string): string[] =>
  [...new Set(String(text || "").split(",").map(clean).filter(Boolean))]

export const webLink = (text: any): string | undefined => {
  try {
    const url = new URL(String(text).trim())
    return /^https?:$/.test(url.protocol) ? url.href : undefined
  } catch {
    return
  }
}

// Why Alexa can't play a link, going by the link alone
export const linkProblem = (link: string): string | undefined => {
  const url = webLink(link)
  if (!url) return "Not a valid link"
  const { protocol, port } = new URL(url)
  if (protocol !== "https:") return "Alexa can't play http links"
  if (port) return `Alexa can't play links with a port (:${port})`
}

const readM3u = (text: string): Entry[] => {
  const entries: Entry[] = []
  let name = "", group = ""
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (/^#EXTINF:/i.test(line)) {
      group = clean(line.match(/group-title="([^"]*)"/i)?.[1])
      // the name follows the first comma that isn't inside quotes
      const rest = line.replace(/[\w-]+="[^"]*"/g, "")
      name = clean(rest.slice(rest.indexOf(",") + 1))
      if (!rest.includes(",")) name = ""
    } else if (/^#EXTGRP:/i.test(line)) {
      group = group || clean(line.slice(8))
    } else if (line && !line.startsWith("#")) {
      const url = webLink(line)
      if (url) {
        const title = name || new URL(url).hostname
        entries.push({ channel: group || title, name: title, url })
      }
      name = group = ""
    }
  }
  return entries
}

const readBackup = (text: string): Entry[] => {
  const data = JSON.parse(text)
  const channels = Array.isArray(data) ? data : data?.channels
  if (!Array.isArray(channels)) throw new Error("no channels")
  return channels.flatMap((c: any) => (Array.isArray(c?.stations) ? c.stations : []).flatMap((s: any) => {
    const url = webLink(s?.url)
    if (!url || !clean(c.name) || !clean(s.name)) return []
    const list = (names: any) => toNicknames((Array.isArray(names) ? names : []).join(","))
    return [{
      channel: clean(c.name), name: clean(s.name), url, nicknames: list(s.nicknames),
      channelNicknames: list(c.nicknames), shuffle: c.shuffle === true,
    }]
  }))
}

export const readPlaylist = (text: string): Entry[] => {
  const body = text.replace(/^\uFEFF/, "").trim()
  return /^[[{]/.test(body) ? readBackup(body) : readM3u(body)
}

export const writeM3u = (channels: any[]) => {
  const plain = (text: any) => clean(text).replace(/"/g, "'")
  return ["#EXTM3U", ...channels.flatMap((c) => c.stations.flatMap((s: any) =>
    [`#EXTINF:-1 group-title="${plain(c.name)}",${clean(s.name)}`, s.url.trim()]))].join("\n") + "\n"
}

export const writeBackup = (channels: any[]) => JSON.stringify({
  app: "my-radio", version: 1,
  channels: channels.map((c) => ({
    name: c.name, shuffle: !!c.shuffle, nicknames: c.nicknames || [],
    stations: c.stations.map((s: any) => ({ name: s.name, url: s.url, nicknames: s.nicknames || [] })),
  })),
}, null, 2) + "\n"

// Adds entries to the list: into a channel with the same name if there is one, or else as a new channel.
// Returns only what has to be saved. Links you already have are skipped.
export const planAdd = (channels: any[], entries: Entry[]) => {
  const urls = new Set(channels.flatMap((c) => c.stations.map((s: any) => webLink(s.url))))
  const changed = new Map<string, any>()
  const created: any[] = []
  for (const e of entries) {
    if (urls.has(e.url)) continue
    urls.add(e.url)
    const station: any = { name: e.name, url: e.url }
    if (e.nicknames?.length) station.nicknames = e.nicknames
    const existing = channels.find((c) => sameName(c.name, e.channel))
    if (existing) {
      const stations = changed.get(existing.uid) || [...existing.stations]
      changed.set(existing.uid, [...stations, station])
      continue
    }
    let channel = created.find((c) => sameName(c.name, e.channel))
    if (!channel) {
      channel = { name: e.channel, stations: [], shuffle: !!e.shuffle }
      if (e.channelNicknames?.length) channel.nicknames = e.channelNicknames
      created.push(channel)
    }
    channel.stations.push(station)
  }
  return { created, changed: [...changed].map(([uid, stations]) => ({ uid, stations })) }
}
