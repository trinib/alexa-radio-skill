import { fuzzy, randomItem, filterArray } from "~~/composables/useUtils"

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

export const searchTrack = (query: string, channels: { name: any; stations: any[]; }[]) => {

  // console.log("search track", query, channels)
  let searchChannels = fuzzy(channels, 'name');
  let channel = searchChannels(query)
  let station = getStation(query, channels)
  let track;
  // get channel
  // If a channel matches the search term, it takes priority over station match
  // if recentlyPlayed, return that
  if (channel && channel.length > 0) {
    let recent = getCurrentVersion(channel[0].recentlyPlayed, channels)
    if (recent) {
      return recent
    } else if (channel[0].shuffle) {
      track = randomItem(channel[0].stations)
      track.channel = channel[0].name
      // else if shuffle is on, return random station
      return track
    } else {
      // else return first station 
      track = channel[0].stations[0]
      track.channel = channel[0].name
      return track
    }
  }
  // else check if station was found
  // @ts-ignore
  else if (station) {
    return station
  }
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

export const getStation = (stationName: any, channels: { name: any; stations: any[]; }[]) => {
  // @ts-ignore
  let allStations: any[] = []
  channels.map((channel: { name: any; stations: any[]; }) => {
    let channelName = channel.name
    channel.stations.map(station => {
      station.channel = channelName
      allStations.push(station)
    })
  })

  let searchAllStations = fuzzy(allStations, 'name');
  let station = searchAllStations(stationName)

  if (station && station.length > 0) {
    return station[0]
  }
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