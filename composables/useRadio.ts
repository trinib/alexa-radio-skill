import { fuzzy, randomItem, filterArray } from "~~/composables/useUtils"

// Your order from the site. Channels that were never moved go last.
export const sortChannels = (channels: any[]) =>
  [...channels].sort((a, b) => (a.order ?? Infinity) === (b.order ?? Infinity) ? 0 : (a.order ?? Infinity) - (b.order ?? Infinity))

export const getNextTrack = (channels: [], token: string) => {
  if (!channels || !token) return

  let stationName = token.split('::')[1]
  let searchChannels = fuzzy(channels, 'name');
  let channel = searchChannels(token.split('::')[0])
  channel = channel[0]
  if (!channel) return
  let nextTrack = {};
  if (channel.shuffle) {
    // get random station, but not the one currently playing
    let tracks = filterArray(channel.stations, stationName);
    if (tracks && tracks.length > 0) {
      nextTrack = randomItem(tracks)
    }
  } else {
    // find index of station, check if index+1, then return
    // console.log(channel)
    for (let i = 0; i < channel.stations.length; i++) {
      const station = channel.stations[i];
      // @ts-ignore
      if (station.name == stationName) {
        // check if there is a track with index+1
        if (channel.stations[i + 1]) {
          nextTrack = channel.stations[i + 1]
          break;
        }
      }
    }
  }

  // @ts-ignore - end of the channel: nothing left to queue
  if (!nextTrack.url) return
  // @ts-ignore
  nextTrack["channel"] = channel.name
  return nextTrack
}

// First station of the channel that is playing
export const getFirstTrack = (channels: any[], token: string) => {
  const channel = channels.find((c) => c.name == token.split('::')[0])
  if (!channel || !channel.stations || !channel.stations.length) return
  return { ...channel.stations[0], channel: channel.name }
}

// The station before the one playing, going round to the last one from the first
export const getPreviousTrack = (channels: any[], token: string) => {
  const channel = channels.find((c) => c.name == token.split('::')[0])
  if (!channel || !channel.stations || !channel.stations.length) return
  const count = channel.stations.length
  const current = channel.stations.findIndex((s: any) => s.name == token.split('::')[1])
  return { ...channel.stations[current < 1 ? count - 1 : current - 1], channel: channel.name }
}

// First station of the channel before the one playing, going round to the last channel
export const getPreviousChannelTrack = (channels: any[], token: string) => {
  const usable = channels.filter((c) => c.stations && c.stations.length)
  if (!usable.length) return
  const current = usable.findIndex((c) => c.name == token.split('::')[0])
  const channel = usable[current < 1 ? usable.length - 1 : current - 1]
  const station: any = channel.shuffle ? randomItem(channel.stations) : channel.stations[0]
  return { ...station, channel: channel.name }
}

// First station of the channel after the one playing, going back to the top after the last
export const getNextChannelTrack = (channels: any[], token: string) => {
  const usable = channels.filter((c) => c.stations && c.stations.length)
  if (!usable.length) return
  const current = usable.findIndex((c) => c.name == token.split('::')[0])
  const channel = usable[(current + 1) % usable.length]
  const station: any = channel.shuffle ? randomItem(channel.stations) : channel.stations[0]
  return { ...station, channel: channel.name }
}

// Words people add or drop when they say a station's name
const FILLER = ["radio", "fm", "station", "channel", "the", "some", "please"]

const wordsOf = (text: string) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean)

// True if the words differ by one letter at most, such as "vibes" and "vibez"
const nearlySame = (a: string, b: string) => {
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const rest = (x: string, skip: number) => x.slice(i + skip)
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1)
}

// How well a name fits what was said: 1 is the same name, 5 is a guess, 0 is no match
const matchLevel = (said: string[], name: string) => {
  const words = wordsOf(name)
  const joined = words.join("")
  if (!said.length || !words.length) return 0
  if (said.join("") === joined) return 1
  if (said.every((w) => words.includes(w))) return 2
  if (said.every((w) => words.some((n) => n.startsWith(w)))) return 3
  if (said.join("").length > 2 && joined.includes(said.join(""))) return 4
  if (said.every((w) => words.some((n) => n.startsWith(w) || nearlySame(w, n)))) return 5
  return 0
}

export interface Match { channel: string; station?: string }

// Every channel and station that fits what was said equally well, best fit only.
// Pass "only" to choose from an earlier list of matches.
export const findMatches = (query: string, channels: any[], only?: Match[]): Match[] => {
  const usable = channels.filter((c) => c.stations && c.stations.length)
  const all: Match[] = only || [
    ...usable.map((c) => ({ channel: c.name })),
    ...usable.flatMap((c) => c.stations.map((s: any) => ({ channel: c.name, station: s.name }))),
  ]
  // a channel or station goes by its name and any nicknames
  const namesOf = (m: Match): string[] => {
    const channel = channels.find((c) => c.name == m.channel)
    const item = m.station === undefined ? channel : channel?.stations.find((s: any) => s.name == m.station)
    return [m.station ?? m.channel, ...(item?.nicknames || [])]
  }
  const said = wordsOf(query)
  const short = said.filter((w) => !FILLER.includes(w))

  for (const words of short.length && short.length < said.length ? [said, short] : [said]) {
    const levels = all.map((m) => Math.min(...namesOf(m).map((name) => matchLevel(words, name) || Infinity)))
    const best = Math.min(...levels)
    if (!Number.isFinite(best)) continue
    const found = all.filter((_, i) => levels[i] === best)
    const names = new Set<string>()
    return found.filter((m) => {
      // a matching channel already covers the stations inside it
      if (m.station !== undefined && found.some((c) => c.station === undefined && c.channel === m.channel)) return false
      // two with the same name can't be told apart by voice
      const name = wordsOf(m.station ?? m.channel).join(" ")
      return names.has(name) ? false : !!names.add(name)
    })
  }
  return []
}

// One name for everything you can ask for: the channel, or each station if it has several
export const listNames = (channels: any[]): string[] => [...new Set<string>(
  channels.flatMap((c) => !c.stations?.length ? [] : c.stations.length === 1 ? [c.name] : c.stations.map((s: any) => s.name))
)]

// What to play for a match: that station, or for a channel the last one played, a random one or the first
export const getMatchTrack = (match: Match, channels: any[]) => {
  const channel = channels.find((c) => c.name == match.channel)
  if (!channel || !channel.stations || !channel.stations.length) return
  if (match.station !== undefined) {
    const station = channel.stations.find((s: any) => s.name == match.station)
    return station && { ...station, channel: channel.name }
  }
  const recent = getCurrentVersion(channel.recentlyPlayed, channels)
  if (recent) return recent
  const station: any = channel.shuffle ? randomItem(channel.stations) : channel.stations[0]
  return { ...station, channel: channel.name }
}

// A saved "recently played" entry keeps the URL it had when it was stopped.
// Look the station up again so edited URLs are used and deleted ones are skipped.
export const getCurrentVersion = (recent: any, channels: any[]) => {
  if (!recent) return
  const channel = channels.find((c) => c.name == recent.channel)
  const station = channel?.stations.find((s: any) => s.name == recent.name)
  if (!station) return
  return { ...station, channel: channel.name, offset: station.url == recent.url ? Number(recent.offset) || 0 : 0 }
}

export const getUpdatedChannel = (token: string, offset: number, channels: []) => {

  let searchChannels = fuzzy(channels, 'name');
  let channel = searchChannels(token.split('::')[0])

  // @ts-ignore
  let searchStations = fuzzy(channel[0].stations, 'name');
  // @ts-ignore
  let stationName = token.split('::')[1]
  let station;

  for (let i = 0; i < channel[0].stations.length; i++) {
    station = channel[0].stations[i];
    // console.log("station", station.name, stationName)
    // @ts-ignore
    if (station.name == stationName) {
      // update the offset
      station.offset = offset
      break
      // console.log("offset", stationName)
    }
  }

  // update channel with recentlyPlayed
  channel[0].recentlyPlayed = {
    name: station.name,
    url: station.url,
    offset: offset || 0,
    channel: channel[0].name
  }

  return channel[0]

  // update library with recentlyPlayed
  // let data = {
  //   recentlyPlayed: {
  //     name: station[0].name,
  //     url: station[0].url,
  //     offset: station[0].offset,
  //     channel: channel[0].name
  //   }
  // 
}

export const getRandomTrack = (channels: []) => {
  let randomChannelIndex = Math.floor(Math.random() * channels.length);
  let randomChannel: {recentlyPlayed: {}, stations: []} = channels[randomChannelIndex];
  
  // if shuffle on 
  // @ts-ignore
  let randomStationIndex = Math.floor(Math.random() * randomChannel?.stations.length);
  // @ts-ignore
  let randomStation = randomChannel.stations[randomStationIndex];
  // else
  // if there is recentlyPlayed
  const recent = getCurrentVersion(randomChannel.recentlyPlayed, channels)
  // @ts-ignore
  return recent || { ...randomChannel.stations[0], channel: randomChannel.name }
}

export const getOutputSpeech = (responses: [], type: string) => {
  // @ts-ignore - nothing is saved until the Settings page has been used
  const saved = responses && responses[type]?.filter(Boolean)
  return saved && saved.length ? randomItem(saved) : defaultResponses[type]
}

const defaultResponses: Record<string, string> = {
  launch: "Welcome back. Playing",
  now_playing: "Now playing",
  next_playing: "Next is",
  stop_playing: "Goodbye!",
}