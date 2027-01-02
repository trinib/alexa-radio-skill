# My Radio

Play your own radio stations and audio streams on an Echo. You manage the playlist on a web page and ask for stations by voice:

> "Alexa, ask my radio to play blues"

It runs on the free tiers of Firebase and Vercel. You don't need an AWS account.

```mermaid
flowchart LR
  E[Echo] --> A[Alexa skill]
  A -->|/api/alexa| V[Your Vercel site]
  B[Your browser] -->|add stations| V
  V <--> F[(Firestore)]
  E -.->|plays the stream| S[Radio station]
```

## What you need

- A Google account, for [Firebase](https://console.firebase.google.com)
- A [Vercel](https://vercel.com) account
- An [Amazon developer](https://developer.amazon.com/alexa/console/ask) account that uses **the same login as your Echo**

## 1. Firebase

1. Create a project in the [Firebase console](https://console.firebase.google.com). Use it only for this.
2. Add a **Web app** (the `</>` icon). Note the `apiKey` and `projectId` it shows you.
3. Open **Firestore** and click **Create database**.
4. Open **Authentication**, click **Get started** and turn on **Email/Password**.
5. In **Authentication > Users**, click **Add user** and choose an email and a strong password that you use nowhere else. Copy the **User UID** it shows.
6. Go back to **Firestore > Rules**, paste this with your own UID, and publish:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == 'YOUR-USER-UID';
    }
  }
}
```

Only that user can now see or change your stations.

## 2. Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ftrinib%2Falexa-radio-skill&env=FIREBASE_API_KEY,FIREBASE_PROJECT_ID,FIREBASE_EMAIL,FIREBASE_PASSWORD&envDescription=See%20step%201%20of%20the%20README)

Click the button and enter your `apiKey` as `FIREBASE_API_KEY` and your `projectId` as `FIREBASE_PROJECT_ID`. `FIREBASE_EMAIL` and `FIREBASE_PASSWORD` are the user you added in step 1. Alexa's requests use them to read your stations.

Or use the command line:

```bash
git clone https://github.com/trinib/alexa-radio-skill
cd alexa-radio-skill
npx vercel link
npx vercel env add FIREBASE_API_KEY production
npx vercel env add FIREBASE_PROJECT_ID production
npx vercel env add FIREBASE_EMAIL production
npx vercel env add FIREBASE_PASSWORD production
npx vercel --prod
```

Then open your site, sign in and add a channel with at least one station.

Check that Alexa can reach it, using your own address:

```bash
curl -X POST https://YOUR-SITE.vercel.app/api/alexa -d '{}'
```

`Not a valid Alexa request` is the right answer: the site is up, and it turns away anything that didn't come from Alexa.

## 3. Alexa skill

In the [Alexa developer console](https://developer.amazon.com/alexa/console/ask):

1. Create a skill with a **Custom** model and your own hosting (**Provision your own**). Start from scratch, and pick the same English locale as your Echo.
2. **Build > Interfaces:** turn on **Audio Player** and save.
3. **Build > JSON Editor:** paste in [`alexa/interaction-model.json`](alexa/interaction-model.json) and save.
4. **Build > Endpoint:** choose **HTTPS** and put `https://YOUR-SITE.vercel.app/api/alexa` in **Default Region**. For the certificate, choose the option that says your endpoint is a **sub-domain of a domain that has a wildcard certificate**. Save.
5. Build the skill.
6. **Test** tab: set testing to **Development**.

The skill now works on every Echo on your account. You don't need to publish it.

## Voice commands

| Say | What happens |
|---|---|
| "Alexa, open my radio" | Plays the station you last paused, or the first one in a channel |
| "Alexa, ask my radio to play *name*" | Plays that channel or station |
| "Alexa, next" / "Alexa, previous" | Changes channel |
| "Alexa, ask my radio for next station" | Plays the next station in the same channel |
| "Alexa, ask my radio for previous station" | Plays the previous station in the same channel |
| "Alexa, pause" / "Alexa, resume" | Live radio comes back live. Podcasts and other files carry on from where you paused |
| "Alexa, ask my radio what stations do I have" | Reads your stations out, eight at a time. Say "more" for the rest |
| "Alexa, ask my radio what song is this" | Says the song, if the station sends song names |

"Next" and "previous" follow the order on your page and go round at the ends. Drag the dots on a channel to move it. Only Alexa's built-in commands work without "ask my radio".

Short names that are spelled the way they sound work best. You only need to say part of it, such as "trini" for "Trini Mix Vibez Radio". If more than one matches, Alexa reads them out and you answer with the name or the number.

## Change the name you say to Alexa

"My radio" is the skill's **invocation name**. To change it:

1. Open the [Alexa developer console](https://developer.amazon.com/alexa/console/ask) and click your skill.
2. Go to **Build > Invocations > Skill Invocation Name**.
3. Type the new name in lowercase, for example `my radio`, and save.
4. Click **Build skill** and wait for it to finish.
5. Say "Alexa, open *new name*".

You can also change it in **Build > JSON Editor**, then save and build:

```json
"invocationName": "my radio"
```

Rules for the name:

- Use two or more words, all in lowercase, with no digits or symbols.
- Don't use "Alexa", "Amazon", "Echo", "skill" or "app".
- Don't use command words such as "open", "play", "ask" or "start".
- A two-word name can't include "the", "a", "an", "for", "to" or "of".

If Alexa opens something else, such as a built-in radio service, pick a more unusual name. You don't need to change anything on Vercel or Firebase.

## On the site

- **Listen:** press play next to any station.
- **Link check:** green works on Alexa, amber plays but not on Alexa, red isn't playing. Results are kept for half an hour.
- **Find stations:** search by name, style or country, listen, then add.
- **Nicknames:** edit a channel to add other names you want to say.
- **Import / export:** load an `.m3u` file, or download a backup of your list.
- **Phone icon:** open the site on your phone and choose **Add to Home Screen** in the browser menu.

## Troubleshooting

| Problem | Fix |
|---|---|
| Alexa or `curl` gets a Vercel login page | Turn off **Deployment Protection** in the Vercel project settings |
| "I can't read your channels" | Check the UID in the Firestore rules and all four Firebase values, then redeploy. `Server sign-in failed` in the logs means the email or password is wrong |
| "Sorry. I did not find..." | Listen to the name Alexa repeats back, then rename the station to match |
| Alexa says the name but nothing plays | The stream must be public, `https` and on port 443, so links with `http://` or a port like `:8443` won't play. If the link looks right, the station may be down: look for `Playback failed` in the logs |
| Anything else | Run `npx vercel logs https://YOUR-SITE.vercel.app` |

## Optional

- **Only accept your own skill:** add `ALEXA_SKILL_ID` in Vercel with the ID from the Alexa console (`amzn1.ask.skill...`), then redeploy.
- **Run it on your computer:** put the four `FIREBASE_` values in a `.env` file, then run `npm install` and `npm run dev`. Use Node 24.

## Credits

Based on [alexa-radio-skill](https://github.com/balsimpson/alexa-radio-skill) by balsimpson. This version:

- runs the skill on Vercel, because Amazon closed Alexa-hosted skills to new ones in December 2026
- checks that every request really comes from Alexa
- builds on a Node version that Vercel still supports
- has a login, so only you can see or change your stations
- works on a fresh install, before any settings are saved
- adds next and previous for channels and stations
- always starts live radio live, instead of from a saved position
