// The Alexa skill. Alexa posts every request here, so no Lambda is needed.
import Alexa from "ask-sdk-core";
import { queryRadio } from "~~/server/utils/queryRadio";
import { verifyAlexaRequest } from "~~/server/utils/verifyAlexaRequest";

const callRadio = queryRadio;

const tokenOf = (track: any) => `${track.channel}::${track.name}`;
const intentIs = (input: any, ...names: string[]) =>
  Alexa.getRequestType(input.requestEnvelope) === "IntentRequest"
  && names.includes(Alexa.getIntentName(input.requestEnvelope));
// & and < in a station name would break Alexa's speech markup
const say = (text: string) => Alexa.escapeXmlCharacters(text);

const playResponse = (input: any, { track, speech, choices, listFrom }: any) => {
  if (listFrom !== undefined) {
    input.attributesManager.setSessionAttributes({ listFrom });
    return input.responseBuilder.speak(say(speech)).reprompt("Which one should I play?").getResponse();
  }
  if (choices) {
    // keep listening, and remember the list for the answer
    input.attributesManager.setSessionAttributes({ choices });
    return input.responseBuilder.speak(say(speech)).reprompt("Say the name or the number.").getResponse();
  }
  if (!track || !track.url) {
    return input.responseBuilder.speak(say(speech || "I found nothing to play.")).getResponse();
  }
  return input.responseBuilder
    .speak(say(`${speech || "Now playing"} ${track.name}`))
    .addAudioPlayerPlayDirective("REPLACE_ALL", track.url, tokenOf(track), Number(track.offset) || 0)
    .withShouldEndSession(true)
    .getResponse();
};

const LaunchHandler = {
  canHandle: (input: any) => Alexa.getRequestType(input.requestEnvelope) === "LaunchRequest",
  handle: async (input: any) => playResponse(input, await callRadio({ launch: "1" })),
};

// "the second one" as 2, or undefined
const ORDER = [["1", "one", "first"], ["2", "two", "second"], ["3", "three", "third"], ["4", "four", "fourth"], ["5", "five", "fifth"]];
const pickFrom = (said: string) => {
  const words = said.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ").filter((w) => !["the", "number", "option", "play"].includes(w));
  if (words.length === 2 && words[1] === "one") words.pop();
  if (words.length !== 1) return;
  return ORDER.findIndex((names) => names.includes(words[0].replace(/^(\d)(st|nd|rd|th)$/, "$1"))) + 1 || undefined;
};

const PlayHandler = {
  canHandle: (input: any) => intentIs(input, "PlayMediaIntent", "ChooseIntent"),
  async handle(input: any) {
    const slot = Alexa.getIntentName(input.requestEnvelope) === "ChooseIntent" ? "CHOICE" : "SEARCH_TERM";
    const search = Alexa.getSlotValue(input.requestEnvelope, slot);
    const { choices } = input.attributesManager.getSessionAttributes();
    return playResponse(input, await callRadio(search ? { search, choices, pick: pickFrom(search) } : { launch: "1" }));
  },
};

const ListHandler = {
  canHandle: (input: any) => intentIs(input, "ListStationsIntent", "MoreIntent"),
  async handle(input: any) {
    const more = Alexa.getIntentName(input.requestEnvelope) === "MoreIntent";
    const from = more ? input.attributesManager.getSessionAttributes().listFrom || 0 : 0;
    return playResponse(input, await callRadio({ list: from }));
  },
};

// The radio pauses while Alexa answers, then carries on by itself
const SongHandler = {
  canHandle: (input: any) => intentIs(input, "WhatSongIntent"),
  async handle(input: any) {
    const player = input.requestEnvelope.context.AudioPlayer || {};
    const { speech } = player.token ? await callRadio({ song: player.token }) : { speech: "Nothing is playing." };
    return input.responseBuilder.speak(say(speech)).withShouldEndSession(true).getResponse();
  },
};

const ResumeHandler = {
  canHandle: (input: any) => intentIs(input, "AMAZON.ResumeIntent"),
  handle: async (input: any) => playResponse(input, await callRadio({ resume: "1" })),
};

const NextStationHandler = {
  canHandle: (input: any) => intentIs(input, "NextStationIntent"),
  async handle(input: any) {
    const player = input.requestEnvelope.context.AudioPlayer || {};
    return playResponse(input, await callRadio(player.token ? { skip: player.token } : { launch: "1" }));
  },
};

const NextChannelHandler = {
  canHandle: (input: any) => intentIs(input, "AMAZON.NextIntent", "NextChannelIntent"),
  async handle(input: any) {
    const player = input.requestEnvelope.context.AudioPlayer || {};
    return playResponse(input, await callRadio(player.token ? { nextChannel: player.token } : { launch: "1" }));
  },
};

const PreviousStationHandler = {
  canHandle: (input: any) => intentIs(input, "PreviousStationIntent"),
  async handle(input: any) {
    const player = input.requestEnvelope.context.AudioPlayer || {};
    return playResponse(input, await callRadio(player.token ? { previous: player.token } : { launch: "1" }));
  },
};

const PreviousChannelHandler = {
  canHandle: (input: any) => intentIs(input, "AMAZON.PreviousIntent", "PreviousChannelIntent"),
  async handle(input: any) {
    const player = input.requestEnvelope.context.AudioPlayer || {};
    return playResponse(input, await callRadio(player.token ? { previousChannel: player.token } : { launch: "1" }));
  },
};

const StopHandler = {
  canHandle: (input: any) => intentIs(input, "AMAZON.PauseIntent", "AMAZON.StopIntent", "AMAZON.CancelIntent"),
  async handle(input: any) {
    const player = input.requestEnvelope.context.AudioPlayer || {};
    let speech = "Goodbye!";
    if (player.token) {
      try {
        ({ speech } = await callRadio({ stop: player.token, offset: player.offsetInMilliseconds || 0 }));
      } catch (error: any) {
        console.log("Could not save the position:", error.message);
      }
    }
    return input.responseBuilder.speak(say(speech)).addAudioPlayerStopDirective()
      .withShouldEndSession(true).getResponse();
  },
};

const HelpHandler = {
  canHandle: (input: any) => intentIs(input, "AMAZON.HelpIntent", "AMAZON.FallbackIntent"),
  handle: (input: any) => input.responseBuilder
    .speak("Say play, then the name of one of your channels or stations.")
    .reprompt("What should I play?")
    .getResponse(),
};

// Alexa allows no speech in answers to these events
const AudioEventHandler = {
  canHandle: (input: any) => Alexa.getRequestType(input.requestEnvelope).startsWith("AudioPlayer."),
  async handle(input: any) {
    const { request } = input.requestEnvelope;
    if (request.type === "AudioPlayer.PlaybackFailed") console.log("Playback failed:", JSON.stringify(request));
    if (request.type === "AudioPlayer.PlaybackNearlyFinished") {
      const { track } = await callRadio({ queue: request.token });
      if (track && track.url) {
        input.responseBuilder.addAudioPlayerPlayDirective("ENQUEUE", track.url, tokenOf(track), 0, request.token);
      }
    }
    return input.responseBuilder.getResponse();
  },
};

const SilentHandler = {
  canHandle: () => true,
  handle: (input: any) => input.responseBuilder.getResponse(),
};

const ErrorHandler = {
  canHandle: () => true,
  handle(input: any, error: any) {
    console.log("Error:", error.message);
    const type = Alexa.getRequestType(input.requestEnvelope);
    if (type === "LaunchRequest" || type === "IntentRequest") {
      input.responseBuilder.speak("Sorry, something went wrong with your radio.");
    }
    return input.responseBuilder.getResponse();
  },
};

const skill = Alexa.SkillBuilders.custom()
  .addRequestHandlers(LaunchHandler, PlayHandler, ListHandler, SongHandler, ResumeHandler, NextStationHandler, NextChannelHandler,
    PreviousStationHandler, PreviousChannelHandler, StopHandler,
    HelpHandler, AudioEventHandler, SilentHandler)
  .addErrorHandlers(ErrorHandler)
  .create();

export default defineEventHandler(async (event) => {
  const body = (await readRawBody(event)) as string;
  try {
    await verifyAlexaRequest(body, event.node.req.headers);
  } catch (error: any) {
    console.log("Rejected request:", error.message);
    event.node.res.statusCode = 400;
    return { error: "Not a valid Alexa request" };
  }
  return skill.invoke(JSON.parse(body));
});
