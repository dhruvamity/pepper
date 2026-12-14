# Pepper — self-hosted music player

A mobile-first music player (Spotify-style UI from the Figma kit) with an admin upload panel, automatic metadata extraction, listening analytics and a hybrid recommender.

## Run it now (local mode, no accounts needed)

```bash
npm install
npm run dev
```

Open http://localhost:3000, enter a name and pick **Continue as admin**, then go to **Admin → Upload** and drop MP3/M4A/FLAC files (or a whole folder). Data lives in `./.data`; `npm run local:reset` wipes it. Tests: `npm test`.

## Go to production (Firebase + R2 + B2)

1. **Firebase**: create a project, enable *Authentication → Google* and *Email/Password*, create a *Firestore* database, and copy the web config + a service-account key into `.env.local` (see `.env.example`). Add your email to `ADMIN_EMAILS`. Deploy the rules and indexes with `firebase deploy --only firestore --project <your-project-id>` (the rules deny all direct client access; the index powers each listener's play history).
2. **Cloudflare R2** and/or **Backblaze B2**: create a private bucket plus an S3 API key, and fill in the `R2_*` / `B2_*` variables. More Backblaze buckets go in `B2_2_*`, `B2_3_*`, … (any number). Each upload goes to a bucket with room: `STORAGE_STRATEGY=fill-first` fills R2 first, then each B2 bucket in turn; `balance` picks the bucket with the most free space. Set each bucket's *Lifecycle Settings* to keep only the last version, so deleted songs free their space.
3. **Bucket CORS** (browsers upload directly to the buckets and stream from them): run `npm run setup:cors -- https://your-domain` once, and again after adding a bucket. If a provider rejects it, allow your origin for `GET, HEAD, PUT` with all headers in that bucket's CORS settings.
4. Deploy to Vercel (or any Node host) with the same environment variables. Add the domain to *Firebase Auth → Authorized domains*. Set a random `CRON_SECRET` in Vercel; the daily job in `vercel.json` removes abandoned uploads, expired Jam rooms and requests, and stale listening activity.

To keep Pepper to people you know, list their emails in `LISTENER_EMAILS` (or `@domain.com`); others who sign in see a "not on the guest list" page. Admin rights go to emails in `ADMIN_EMAILS` once verified (Google sign-in is verified automatically; email sign-ups get a verification link). To develop without touching production, run `firebase emulators:start --only auth,firestore --project demo-pepper` (the Firestore emulator needs Java 21) and set the emulator variables at the bottom of `.env.example`.

## Friends, Jams and collaborative playlists

Open **Friends & Jams** from the desktop sidebar, the **You** tab on phones (which also holds your stats, playback settings and admin tools), or **Jam → Jam with friends**. An active Jam shows as a pill above the phone mini player. Share your invite link (or let a friend scan its QR code): opening `/add/<code>` connects you in one tap, and **Replace link** retires links you already sent out. Raw Pepper IDs still work. Friends’ activity shows what accepted contacts choose to share. New accounts share with accepted contacts by default, and existing accounts keep their saved privacy choices. You can turn sharing off or select individual contacts under **Your activity privacy**.

Use **Invite to Jam** next to a friend. Requests expire after 30 minutes. When the recipient accepts, the requester can join their room. The Jam status shows when you’re in a room or reconnecting. Refreshing a tab can restore the Jam. A closed tab drops out after a short grace period, and a lost connection expires on its own. The room ends when the host’s last connection expires.

**Your Library** pins Liked Songs at the top, switches between list and grid, and filters by playlists, artists, albums or recently played. Playlist owners can upload a custom cover from **Edit details** (stored next to song covers, cleaned up like any abandoned upload). Every listener has a profile at `/user/<id>` (most-played artists and public playlists; switch it to contacts-only or hide top artists from the Friends page). Your own playlists are private until you choose **Who can see this** → anyone with the link, or public (listed on your profile); others can save link and public playlists to their library.

Playlist owners can invite accepted contacts as editors. Pepper logs edits, handles concurrent additions, and requires the current revision to replace the full song order.

## Play a song on an Echo

**Play on Alexa** sends an MP3 or M4A song from Pepper to an Echo over Wi-Fi. Pepper gives Voice Monkey a temporary signed URL to the audio in your private R2 or Backblaze B2 bucket. The Echo can fetch the song after you close Pepper.

1. Enable Voice Monkey in the Alexa app using the Amazon account linked to your Echo. Create a Voice Monkey **Speaker** for the Echo and follow the pairing steps to connect it with an Alexa Routine. [Voice Monkey setup](https://voicemonkey.io/docs/getting-started/add-device)
2. Create a Voice Monkey API token and set it in the server environment as `VOICE_MONKEY_API_TOKEN`. Set `ALEXA_PEPPER_USER_ID` to the ID shown on your profile card under **Account**. Restart the local server or redeploy and sign into that Firebase account. Pepper discovers Voice Monkey Speakers automatically. [API tokens](https://voicemonkey.io/docs/api/authentication)
3. Open an MP3 or M4A song up to four minutes long, select **More options → Play on Alexa**, and choose your Echo. If it stays silent, check its pairing in Voice Monkey and the Alexa app. [Voice Monkey media limits](https://voicemonkey.io/docs/media#using-audio)

For longer songs, create one enabled Flow per Speaker. Name it `Pepper: <speaker-id>` using the device ID from Voice Monkey. Connect **Start → Audio**, select the matching Speaker, and choose **Long audio**. Save to get the four-digit Flow reference, then set the track URL to `{PEPPER_AUDIO_URL_1234}`, replacing `1234` with that reference. Pepper discovers the Flow by name. [Long audio Flows](https://voicemonkey.io/docs/flows#the-audio-node)

For an explicit mapping, set `ALEXA_SPEAKERS` to a JSON array such as `[{"name":"Bedroom Echo Dot","flow":"1234"}]`. Pepper uses those Flows in place of discovery.

Each request starts the chosen song from the beginning. Pepper pauses an active browser copy of that song when Voice Monkey accepts the request, and reports the request as sent while the Echo starts independently. Use “Alexa, stop” to stop the Echo. Queue continuation, autoplay, seek and playback status on the website are outside this version.

## Import a music collection

For a whole collection — one sub-folder per playlist — use the import command instead of the upload page. It runs on the computer that has the files and writes straight to the database and buckets from `.env.local`:

```bash
npm run import -- "/path/to/collection" --dry-run   # what would happen: copies found, space needed
npm run import -- "/path/to/collection"             # do it
```

- **Copies**: the same song in several folders is stored once and listed in every playlist. Copies are found by file hash, the YouTube Music link in the tags, audio fingerprints (`brew install chromaprint` for `fpcalc`) and title + artist + length. Different versions (remake, female version, reprise) stay separate songs.
- **Audio**: re-encoded to AAC 160 kbps (`--bitrate 192`, or `--keep-original`), analysed for tempo/energy like the upload page, covers resized, lyrics from LRCLIB, artist photos and similar artists from Deezer. Needs `ffmpeg` (macOS uses Apple's AAC encoder).
- **Playlists**: each folder becomes a shared playlist everyone sees (Home, Search), in the order of `MUSIC_CATALOG.md` if the folder has one, otherwise download order. `--no-playlists` skips them.
- **Database**: songs are saved 50 at a time, a few writes each (about 3,000 for 1,700 songs; Firestore's free tier allows 20,000 a day). Empty or unreadable files are listed in the report (`.data/imports/`).
- **Safe to repeat**: songs already in Pepper are skipped, so you can stop with Ctrl+C, run again later, or add `--limit 20` to try a few first.

Check how well autoplay continues from a single song on your library with `npm run eval:autoplay` (hides a quarter of each playlist and counts how many autoplay finds again).

## System controls and the floating player

- **Notification, lock screen, media keys:** Pepper describes the current song through the Media Session API. Skips, natural song ends and autoplay keep one session up, so the controls don't disappear between songs. `e2e/media-session.spec.ts` checks this against Chrome's own session list.
- **Floating player:** the picture-in-picture button in the player opens a small always-on-top window in desktop browsers that support one (Chromium browsers and current Firefox). On Android it opens the system's floating bubble. Safari has neither, so the button is hidden there.
- **OnePlus Live Alerts:** OxygenOS decides which apps may use the status bar capsule, and a website plays through the browser's app. Pepper can't add itself to that list; the floating bubble is the closest equivalent.
- **Pausing while you dictate:** a website can't see another app using the microphone. Dictation apps that pause the system's current player work with Pepper, for example Wispr Flow's **Settings → Experimental → Pause music while dictating**.

## Focus, tuning and insight

- **Sleep and focus timer:** the dial in **Playback settings** pauses playback after the chosen minutes (it is called a focus timer in Salt). Salt's Home also has **Focus today**: minutes listened today against a daily goal you set, with a one-tap 25-minute session.
- **Tune this mix:** the sliders button on a mix or song page adjusts energy, tempo and familiarity. The picks update live, and autoplay and song radio follow the setting for that mix or song. Settings are kept per device.
- **Daily goals:** **Your stats** compares today with your average over the earlier days you listened in the last two weeks. Each listener's profile stores one small total per day, counted from the first play after this release.
- **Admin insight:** the dashboard shows daily plays stacked by source, and weekly retention for listeners grouped by the week they joined (up to the 1,000 most recently seen).
- **Announcements:** Home mentions this week's uploads and introduces Salt; a dismissed card stays dismissed on that device.

## How it works

- **Upload**: the browser reads tags (music-metadata), cleans them (`src/lib/metadata/normalize.ts`: `/`-separated artists, `From "Film"` subtitles, site watermarks, label from TENC/©), resizes the embedded cover and extracts its colour, and analyses the audio (tempo, energy, brightness, rhythm). It then uploads via presigned URLs.
- **Recommendations** (`src/lib/recs`): session co-listens, content similarity, decayed taste, popularity and freshness, then MMR diversification. On a synthetic held-out test it reaches hit-rate@10 0.92 (popularity 0.28) — see `tests/recs.test.ts`.
- **Genre & language** (`src/lib/recs/genres.ts`, `src/lib/metadata/language.ts`): genre labels map to canonical genres with related families (Bollywood ~ Indian Pop ~ Punjabi), filled in from Apple's catalog when a file has none; language comes from the lyrics (script or common words), the tag, or the genre. Songs without tags borrow their artist's usual genre and language, and Deezer's related artists link similar artists. *Admin → Manage library → Fill them in* backfills older songs.
- **Shared playlists** (`src/lib/recs/similarity.ts`): songs people put in the same playlist count as similar — the signal Spotify learns from millions of user playlists. Each playlist counts by how focused it is (small, consistent lists more than big catch-alls), and playlists that share songs make their songs somewhat similar too.
- **Playback** (`src/components/player/engine.tsx`): the next song is preloaded on a second audio element. On a skip that element takes over while the old one stays loaded until the new song plays, because Chromium removes the media notification and the Mac's Now Playing entry from a page with nothing loaded; with **Crossfade** (Playback settings, 1–12 s) it starts early and the two blend with equal-power curves before the elements swap. **Normalise volume** attenuates songs louder than −14 dBFS using the loudness analysed at upload (quiet songs are left alone — browsers cannot boost). Speed keeps pitch, the sleep timer pauses after N minutes or at the end of the song, the phone mini player skips on swipe, the queue can be saved as a playlist, and `?` lists the keyboard shortcuts.
- **Autoplay** (`src/lib/recs/autoplay.ts`): a song played from search plays on its own and autoplay queues similar songs right away; when an album or playlist ends, songs the listener let play seed the next ones (the starting album keeps it on course), early skips steer away from similar songs and re-plan what's coming, the session's language is kept, no artist plays twice in a row, only one version of a song plays per session, and tempo/energy change gradually. The next songs are fetched while the last one plays, so there is no gap. On a synthetic library it keeps the language 97.5% of the time (was 67.7%) — see `tests/autoplay.test.ts`.
- **Analytics**: each play is classified as complete, stream, skip or brief and aggregated with increment-only writes to fit Firestore's free tier. The admin dashboard shows plays, listeners, finish/skip rates, recommendation quality, the listening clock and storage.
