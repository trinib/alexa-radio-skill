import { signInServer } from "~~/server/utils/signInServer";
import { songTitle } from "~~/server/utils/songTitle";
import { initializeApp } from "firebase/app";
import { getDocsFromFirestore, getDocFromFirestore, updateDocInFirestore, setDocInFirestore } from "~~/composables/useFirebase";
import { getNextTrack, getFirstTrack, getNextChannelTrack, getPreviousTrack, getPreviousChannelTrack, getRandomTrack, findMatches, getMatchTrack, getUpdatedChannel, getOutputSpeech, getCurrentVersion, sortChannels, listNames } from "~~/composables/useRadio"
import type { Match } from "~~/composables/useRadio"

const MAX_CHOICES = 5;

// "choices" is the list Alexa just read out, when this is the answer to "which one?"
const searchTrackHandler = (searchTerm: string, channels: any[], responses: any, choices?: Match[], pick?: number) => {
  let matches: Match[] = choices ? findMatches(searchTerm, channels, choices) : [];
  if (!matches.length && choices && pick && choices[pick - 1]) matches = [choices[pick - 1]];
  if (!matches.length) matches = findMatches(searchTerm, channels);

  if (!matches.length) return { speech: `Sorry. I did not find ${searchTerm}!` };
  if (matches.length === 1) {
    const track = getMatchTrack(matches[0], channels);
    return track ? { track, speech: getOutputSpeech(responses, "now_playing") } : { speech: `Sorry. I did not find ${searchTerm}!` };
  }

  const list = matches.slice(0, MAX_CHOICES);
  const names = list.map((m, i) => `${i + 1}, ${m.station ?? m.channel}.`).join(" ");
  const count = matches.length > MAX_CHOICES ? `I found ${matches.length}. The first ${MAX_CHOICES} are:` : `I found ${matches.length}:`;
  return { choices: list, speech: `${count} ${names} Which one?` };
}

const PAGE = 8;

const listHandler = (channels: any[], from: number) => {
  const names = listNames(channels);
  if (!names.length) return { speech: "You have no stations yet. Add some on your site." };
  const start = from < names.length ? from : 0;
  const end = start + PAGE;
  const intro = start ? "" : `You have ${names.length} ${names.length === 1 ? "station" : "stations"}. `;
  const more = end < names.length;
  return {
    speech: `${intro}${names.slice(start, end).join(". ")}. Say a name to play it${more ? ", or say more" : ""}.`,
    listFrom: more ? end : 0,
  };
}

const songHandler = async (channels: any[], token: string) => {
  const [channel, name] = token.split("::");
  const station = getCurrentVersion({ channel, name }, channels);
  if (!station) return { speech: "I don't know what's playing. Play one of your stations first." };
  const title = await songTitle(station.url);
  if (!title || title.toLowerCase() === name.toLowerCase()) return { speech: `${name} isn't sending song names right now.` };
  return { speech: `${name} is playing ${title.replace(/ [-–] /g, ", ")}.` };
}

const nextTrackHandler = (channels: [], queue: string, responses: []) => {
  let track = getNextTrack(channels, queue);

  if (track) {
    return {
      track,
      speech: getOutputSpeech(responses, "next_playing")
    };
  } else {
    return {
      speech: "There are no tracks in the queue."
    };
  }
}

// The next station in the same channel, going back to its first one after the last
const skipHandler = (channels: any, token: string, responses: any) => ({
  track: getNextTrack(channels, token) || getFirstTrack(channels, token),
  speech: getOutputSpeech(responses, "next_playing")
})

const nextChannelHandler = (channels: any, token: string, responses: any) => ({
  track: getNextChannelTrack(channels, token),
  speech: getOutputSpeech(responses, "next_playing")
})

// No speech here, so Alexa says "Now playing" instead of "Next is"
const previousHandler = (channels: any, token: string) => ({ track: getPreviousTrack(channels, token) })
const previousChannelHandler = (channels: any, token: string) => ({ track: getPreviousChannelTrack(channels, token) })

const stopTrackHandler = async (channels: [], stopTrack: string, offset: number, responses: []) => {
  // the channel or station may have been renamed or deleted while it was playing
  if (!getCurrentVersion({ channel: stopTrack.split("::")[0], name: stopTrack.split("::")[1] }, channels)) {
    return { speech: getOutputSpeech(responses, "stop_playing") };
  }
  let channelToUpdate = getUpdatedChannel(stopTrack, offset, channels);
  let station = channelToUpdate.recentlyPlayed;

  let updateRes = await updateDocInFirestore("channels", channelToUpdate.uid, channelToUpdate);
  let setRes = await setDocInFirestore("alexa", "recentlyPlayed", {
    channel: channelToUpdate.name,
    name: station.name,
    url: station.url,
    offset: station.offset,
    lastUpdated: Date.now()
  });

  let speech = getOutputSpeech(responses, "stop_playing");
  if (speech) {
    return { speech };
  } else {
    return { speech: "Goodbye!" };
  }
}

const launchTrackHandler = async (channels: [], responses: []) => {
  const recentlyPlayed = getCurrentVersion(await getDocFromFirestore("alexa", "recentlyPlayed"), channels);
  // if alexa/reventlyPlayed is populated, resume it
  if (channels.length > 0) {
    if (recentlyPlayed) {
      console.log("recentlyPlayed", recentlyPlayed)
      return {
        track: recentlyPlayed,
        speech: "Welcome"
      };
    } else {
      // get random channel
      let randomTrack = getRandomTrack(channels);
      console.log("randomTrack", randomTrack)
      return {
        track: randomTrack,
        speech: "Welcome"
      };
    }
  } else {
    console.log("else")
    return {
      speech: `Please add a channel!`
    };
  }
}

const resumeTrackHandler = async (channels: [], responses: []) => {
  const recentlyPlayed = getCurrentVersion(await getDocFromFirestore("alexa", "recentlyPlayed"), channels);
  // if alexa/reventlyPlayed is populated, resume it
  if (recentlyPlayed) {
    return {
      track: recentlyPlayed,
      speech: getOutputSpeech(responses, "launch")
    };
  } else {
    // get random channel
    return {
      speech: `Nothing to resume!`
    };
  }
}

// add another function that logs playback status like streaming, stopped, failed when query.playback
const logPlaybackStatus = (status: string) => {
  let playback_status = status.split('__')[0]
  switch (playback_status) {
    case "streaming":
      console.log("Playback status: Streaming");
      break;
    case "stopped":
      console.log("Playback status: Stopped");
      break;
    case "failed":
      console.log("Playback status: Failed");
      break;
    default:
      console.log("Invalid playback status");
  }
}


// A saved position only makes sense for a file. Live radio has no length and can't be skipped forward.
const isLive = async (url: string) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 2500);
  try {
    const { headers } = await globalThis.fetch(url, { signal: stop.signal });
    return !headers.get("content-length") || /mpegurl|scpls/i.test(headers.get("content-type") || "");
  } catch {
    return true;
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
};

// Not a public address: only the Alexa endpoint calls this
export const queryRadio = async (query: Record<string, any>): Promise<any> => {
  const result: any = await handleQuery(query);
  if (result?.track?.url && Number(result.track.offset) > 0 && (await isLive(result.track.url))) {
    return { ...result, track: { ...result.track, offset: 0 } };
  }
  return result;
};

interface Query {
  launch?: string;
  search?: string;
  choices?: Match[];
  pick?: number;
  list?: number;
  song?: string;
  queue?: string;
  skip?: string;
  nextChannel?: string;
  previous?: string;
  previousChannel?: string;
  resume?: string;
  stop?: string;
  playback?: string;
  offset?: number;
}

const handleQuery = async (query: Query) => {
  const config = useRuntimeConfig();

  const app = initializeApp({
    apiKey: config.private.FIREBASE_API_KEY,
    projectId: config.private.FIREBASE_PROJECT_ID,
  });
  await signInServer(app);

  const saved: any = await getDocsFromFirestore("channels");
  // the helper returns the error instead of throwing it
  if (!Array.isArray(saved)) {
    return { speech: "I can't read your channels. Check the Firestore rules, the Firebase keys and the server sign-in." };
  }
  const channels: any = sortChannels(saved);
  const responses: any = await getDocFromFirestore("alexa", "responses");

  if (query.launch) {
    return launchTrackHandler(channels, responses);
  } else if (query.search) {
    return searchTrackHandler(query.search, channels, responses, query.choices, query.pick);
  } else if (query.list !== undefined) {
    return listHandler(channels, query.list);
  } else if (query.song) {
    return songHandler(channels, query.song);
  } else if (query.skip) {
    return skipHandler(channels, query.skip, responses);
  } else if (query.nextChannel) {
    return nextChannelHandler(channels, query.nextChannel, responses);
  } else if (query.previous) {
    return previousHandler(channels, query.previous);
  } else if (query.previousChannel) {
    return previousChannelHandler(channels, query.previousChannel);
  } else if (query.queue) {
    return nextTrackHandler(channels, query.queue, responses);
  } else if (query.resume) {
    return resumeTrackHandler(channels, responses);
  } else if (query.stop) {
    return stopTrackHandler(channels, query.stop, Number(query.offset) || 0, responses);
  } else if (query.playback) {
    logPlaybackStatus(query.playback);
  }
};
