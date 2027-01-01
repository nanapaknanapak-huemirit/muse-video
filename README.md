# Muse Video

Live UI preview: [nanapaknanapak-huemirit.github.io/muse-video](https://nanapaknanapak-huemirit.github.io/muse-video/)

The GitHub Pages link serves the static Vite UI only; sign-in, API keys, generation and History need the Node/SQLite backend (run locally or deploy to Render below).

A free, bring-your-own-key AI video studio inspired by [muse-video.co](https://muse-video.co/). Turn a text prompt or a single image into a cinematic clip on any of three tracks:

- **CogVideoX-Flash** (`cogvideox-flash`, Zhipu BigModel) — free, silent, 5 seconds, 1080p.
- **LTX 2.5** (`clod/ltx-2p5`, CLōD) — 3 free videos per day, 5–10 seconds, 720p, with sound.
- **Gemini Omni Flash** (`gemini-omni-1.2-flash`, Google) — paid, 5–15 seconds, 360p–1080p, with native audio.

There is no subscription, credit wallet, payment system, watermark, or owner-paid generation. Users sign in and connect their own Zhipu, CLōD and/or Google Gemini API key. Muse Video charges nothing and adds no markup; each provider bills or limits the user's own account directly.

## Features

- **Three BYOK video tracks** with independent API keys and provider-specific limits.
- **Text-to-video and image-to-video** on all providers.
- **Zhipu free track:** silent 5-second 1080p clips, prompt up to 512 characters, JPEG/PNG up to 5 MB, 16:9 or 9:16.
- **CLōD free track:** 3 free videos per day (reset 00:00 UTC), 5 or 10 seconds, 720p, with sound, prompt up to 2,000 characters, JPEG/PNG up to 6 MB, 16:9 or 9:16.
- **Gemini paid track:** native audio, 5 / 10 / 15 seconds, 360p / 720p / 1080p, 16:9 or 9:16.
- **Provider selector** in the home composer and studio with automatic option clamping and cost estimates.
- **Live progress** with polling while a clip renders in the background.
- **Private History** with search, provider/model display, status and format filters, detail view, download, provider-aware retry, reuse settings and delete.
- **Inspiration gallery**, templates, prompt ideas and a free-vs-paid pricing page.
- **Google sign-in** with a local-only dev fallback outside production.
- **Encrypted API key storage** using AES-256-GCM, one encrypted row per provider. Keys are never returned to the browser after saving.
- **Responsive layout** with a desktop sidebar and mobile bottom navigation.

## Tech Stack

- **Frontend:** React 19, React Router 7, TanStack Query, Tailwind CSS v4, Vite, Lucide icons.
- **Backend:** Express 5, Zod, `undici`, `node:sqlite` (`DatabaseSync`), `tsx`.
- **Tests:** Vitest + Supertest.

## Requirements

- **Node.js 22+** (the server uses the built-in `node:sqlite` module).
- A **Zhipu BigModel API key** from [bigmodel.cn/apikey](https://bigmodel.cn/apikey) for the free silent track. Account eligibility and free-model rate/concurrency limits apply.
- A **CLōD API key** from [app.clod.io](https://app.clod.io/) for the free daily track (3 videos/day, no card). Free-allowance eligibility and daily reset rules apply.
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey) on a project with billing enabled for the paid track. Video generation has no Gemini free tier.
- Optional for real sign-in: a Google OAuth **Web application client ID** from Google Cloud Console.

You only need the key for the track you want to use, but connecting more than one lets you switch freely.

## Quick Start

```bash
cd /var/home/mirit/muse-video
npm install
cp .env.example .env
```

For local development, the easiest setup is mock generation, which uses a bundled sample video for all providers instead of calling Zhipu, CLōD or Google:

```bash
GEMINI_MOCK=1 npm run dev
```

- Web app: <http://localhost:5173>
- API: <http://localhost:8788>
- Vite proxies `/api` to port `8788`.

Local dev sign-in is enabled automatically when `NODE_ENV` is not `production`. Click **Start creating → Continue with local dev login** to sign in as the shared test account (`dev@muse.local`).

To use real providers locally, remove `GEMINI_MOCK=1`, start the app, sign in, and paste your Zhipu, CLōD and/or Gemini key in **Settings**. Each key is validated with its provider before it is encrypted and stored. Zhipu validation calls `GET /models`, CLōD validation calls `GET /videos?limit=1`, and Gemini validation calls the Gemini API.

### Port note

The API defaults to **8788** because port `8787` is used by another local service (`dutch-news-he/scripts/serve.mjs`). Change `PORT` and the Vite proxy target in `vite.config.ts` together if you need a different port.

## Environment Variables

Copy `.env.example` to `.env`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8788` | API server port. |
| `APP_URL` | `http://localhost:5173` | Public app URL; used for allowed origins and secure cookies. |
| `GOOGLE_CLIENT_ID` | empty | Google OAuth Web Client ID. Required for real Google sign-in. |
| `KEY_ENCRYPTION_SECRET` | dev fallback only | Secret used to derive the AES-256-GCM key. **Required and must be long/random in production.** |
| `DATA_DIR` | `<cwd>/data` | SQLite database, uploaded images and rendered videos. |
| `OPENCODE_EXPORT_DIR` | `<cwd>/opencode-media` (empty in tests) | Folder where finished clips are copied with a `.json` sidecar for external playback and the OpenCode plugin. Set to an empty value to disable. |
| `MAX_CONCURRENT_JOBS_PER_USER` | `2` | Maximum active clips per account. |
| `MAX_WORKERS` | `3` | Global in-process render concurrency. |
| `DAILY_GENERATION_LIMIT` | `25` | Daily clip creation limit per account. |
| `GEMINI_MOCK` | unset | Set to `1` to simulate **all** providers with the bundled sample clip. Local/test only. |
| `MOCK_DELAY_MS` | `1800` | Simulated render delay when `GEMINI_MOCK=1`. |

### Google sign-in setup

1. In Google Cloud Console, create an OAuth **Web application** client.
2. Add authorized JavaScript origins:
   - `http://localhost:5173`
   - `http://localhost:8788`
   - your production origin (for example `https://muse.example.com`)
3. Set `GOOGLE_CLIENT_ID` to the client ID. No client secret is needed; the browser sends a Google ID token that the server verifies with Google's tokeninfo endpoint.
4. In production, set `NODE_ENV=production`, `APP_URL=https://your-domain`, and disable the dev fallback automatically (it only works outside production).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs Vite and the API together with live reload. |
| `npm run dev:web` | Vite only (`5173`). |
| `npm run dev:api` | API only (`8788`, watch mode). |
| `npm run build` | Builds the frontend into `dist/`. |
| `npm start` | Runs the production server (`NODE_ENV=production`), which serves `dist/` and the API. |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`). |
| `npm test` | Runs the Vitest/Supertest API suite against the mock providers. |
| `npm run clips -- list [--json] [--limit N]` | Lists finished clips with absolute file paths (reads `data/muse.db`; no server needed). |
| `npm run clips -- latest [--json]` | Prints the absolute path of the newest finished clip. |

## Viewing clips (external player + OpenCode)

Finished clips are written to `data/videos/<id>.mp4` and, by default, copied to
`opencode-media/` with a readable name such as
`20270101-101500-gemini-a-slow-dolly-through-a-neon-alley-1a2b3c4d.mp4` plus a
`.json` sidecar (generation id, prompt, provider, model, duration, resolution,
cost, bytes). `opencode-media/` is gitignored and safe to delete; clips over
OpenCode's 20 MiB inline media limit are skipped with a warning.

For promotional videos with music, voiceover and animation, play the exported
MP4 in **VLC** or another external player. Muse Video copies the provider's MP4
bytes untouched (CLōD requests `generate_audio: true`); it never re-encodes or
strips audio. Do not use `opencode-media-panel` for finished audio clips: that
TUI plugin extracts frames with FFmpeg and drops the audio track.
`opencode-media-studio` is optional and only useful for models that accept
audio/video natively; external playback is not required to depend on it.

### Auto-open in VLC (OpenCode Desktop GUI plugin)

The repo ships `.opencode/muse-video/`, configured in `opencode.jsonc`:

- **GUI part** (`init.ts`, `plugin.toml`) watches the workspace's
  `opencode-media/` folder. When a new `.json` sidecar and matching `.mp4` appear,
  it marks the clip seen, shows a **Muse Video clip ready** toast (Open in
  player / Show in folder / Copy path), and auto-opens the newest clip in VLC
  (or the configured player/default app).
- **Server part** (`index.ts`) provides the agent tools:
  - `muse_video_clips` — list exported clips with absolute paths and metadata.
  - `muse_video_show` — attach a clip as `video/mp4` for models that accept
    video input or the OpenCode Media tab. For full-audio review, use VLC.

OpenCode Desktop asks for approval the first time it loads the GUI plugin
(Settings → Extensions → Plugins; it requests the `process` capability for the
VLC spawn fallback). Changing any plugin file changes its hash and asks again;
for development run `opencode-desktop --plugin-hot` or use **Reload**. Existing
clips are ignored on the first run unless `openExistingOnStart` is `true`.

Options in `opencode.jsonc` under the plugin entry:

| Option | Default | Purpose |
| --- | --- | --- |
| `player` | `"vlc"` | External player to launch. `"default"` uses the system default app. |
| `autoOpen` | `true` | Launch the player automatically for each new clip batch. |
| `notify` | `true` | Show the toast with Open / Show in folder / Copy path actions. |
| `openExistingOnStart` | `false` | Open the newest existing clip on first launch instead of only seeding seen ids. |

The GUI watcher is confined to the workspace `opencode-media/` folder. If
`OPENCODE_EXPORT_DIR` points outside the workspace, use the CLI path below or
open the file manually; the server-side export, CLI and tools still work.

### Other ways to open or share a clip

- **CLI.** Run `npm run clips -- latest` to get the newest file path and open it
  with VLC, or `npm run clips -- list --json` for metadata.
- **Ask the agent.** Use `muse_video_clips` for paths and `muse_video_show` to
  attach a clip when a model supports video input.
- **Attach manually.** Drag the exported MP4 into the OpenCode Desktop prompt or
  use **Attach file**. This appears in the session's Media tab; enabling
  **Settings → Experimental → Media in the timeline** also shows it inline.

The Muse Video **History** detail view shows the exported file name with a
**Copy path** button (local, non-production servers only; the API field is
`localVideoPath`). Deleting a clip or account removes its exported MP4 and
sidecar. In production (`NODE_ENV=production`) `localVideoPath` is `null`, and
exports only happen if the server can write to its export folder; remote hosting
such as Render is not reachable from local OpenCode.

## How It Works

1. The browser signs in and stores only an HttpOnly `muse_session` cookie.
2. The user pastes a Zhipu, CLōD and/or Gemini API key. The server validates it with that provider, encrypts it with AES-256-GCM and stores the ciphertext in SQLite keyed by `(user_id, provider)`. Keys are never sent back to the browser.
3. Creating a generation writes a `queued` row with the selected `provider` to SQLite, stores any reference image under `data/uploads`, and enqueues the job in an in-process worker queue.
4. A worker decrypts the matching provider key and dispatches:
   - **Zhipu:** `POST /api/paas/v4/videos/generations` on `open.bigmodel.cn` with `model: 'cogvideox-flash'`, prompt and an optional 1080p `size` (omitting `duration`, which is not part of the CogVideoX schema), retries once without `size` if Zhipu rejects that optional field, then polls `GET /async-result/:id` and downloads the signed MP4 URL.
   - **CLōD:** `POST /v1/videos` on `api.clod.io` with `model: 'clod/ltx-2p5'`, prompt, `seconds`, `aspect_ratio`, `generate_audio: true`, an optional starting `image` data URL and an `Idempotency-Key`, polls `GET /v1/videos/:id` until `completed`, then downloads the signed `download_url` (falling back to authenticated `/content`).
   - **Gemini:** `POST /v1beta/interactions` on Google with `gemini-omni-1.2-flash`, `delivery: 'uri'`, `store: true`, polls the returned file until active, and downloads the MP4.
5. The finished video is written under `data/videos` and copied byte-for-byte to `OPENCODE_EXPORT_DIR` (`opencode-media/` by default) with a `.json` sidecar for external playback and the OpenCode plugin. The browser polls `GET /api/generations/:id` while a clip is active. Completed clips are served through authenticated `/media` and `/source` routes with range support for video playback and seeking.
6. Failed generations store a user-safe error message. Retrying creates a fresh generation with the same provider and settings rather than mutating history.

### Database migration

The `api_keys` table uses composite primary key `(user_id, provider)`. On startup, `migrateDb()` upgrades an older single-key database by copying existing keys to the `gemini` provider and normalizing legacy generation provider values from `google` to `gemini`.

### API overview

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check. |
| `GET` | `/api/config` | Public providers, legacy model summary, options, limits and auth config. |
| `GET` | `/api/auth/me` | Current session user. |
| `POST` | `/api/auth/dev` | Local dev login (disabled in production). |
| `POST` | `/api/auth/google` | Exchange a Google ID token for a session. |
| `POST` | `/api/auth/logout` | Clear the session cookie. |
| `GET` | `/api/account/api-keys` | Status for all provider keys (never the keys themselves). |
| `PUT/DELETE` | `/api/account/api-keys/:provider` | Validate + save or remove one provider key (`zhipu`, `clod` or `gemini`). |
| `GET/PUT/DELETE` | `/api/account/api-key` | Legacy Gemini-only key route retained for compatibility. |
| `DELETE` | `/api/account` | Delete the user, all keys, sessions, uploads and rendered clips. |
| `GET/POST` | `/api/generations` | List latest clips or create a text/image generation (optional `provider`, default `gemini`). |
| `GET/DELETE` | `/api/generations/:id` | Fetch or delete one clip. |
| `POST` | `/api/generations/:id/retry` | Create a fresh generation from a finished/failed clip's provider and settings. |
| `GET` | `/api/generations/:id/media` | Authenticated MP4 stream with range support. |
| `GET` | `/api/generations/:id/source` | Authenticated source image for image-to-video clips. |

## Production Deployment

### Deploy to Render

GitHub Pages hosts only the static Vite UI preview (`.github/workflows/pages.yml` builds `dist/` with `VITE_BASE_PATH=/muse-video/` and publishes it to <https://nanapaknanapak-huemirit.github.io/muse-video/>). Sign-in, API keys, generation, History and media need the Node server, SQLite and persistent storage, so full functionality requires Render or local hosting. The included `render.yaml` Blueprint runs the Docker image on Render with a persistent disk at `/app/data`.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nanapaknanapak-huemirit/muse-video)

1. Click **Deploy to Render**, sign in to Render and connect the GitHub repository.
2. Render creates the `muse-video` Docker web service, generates `KEY_ENCRYPTION_SECRET`, and mounts a 1 GB disk at `/app/data`. A persistent disk requires a paid instance type (Starter or higher); the free instance type cannot keep data across deploys.
3. Set `GOOGLE_CLIENT_ID` to your Google OAuth Web client ID. In Google Cloud Console, add the Render URL (`https://<service-name>.onrender.com`) to **Authorized JavaScript origins**. Without a client ID, production sign-in is disabled.
4. Deploy and open the Render URL. `APP_URL` defaults to Render's `RENDER_EXTERNAL_URL`; set `APP_URL` explicitly if you attach a custom domain, and add that domain to the Google OAuth origins too.

Run one instance only. The in-memory job queue, SQLite database and rendered files live on the attached disk.

### Manual deployment

```bash
cp .env.example .env
# Set at minimum:
# NODE_ENV=production
# KEY_ENCRYPTION_SECRET=<long random secret>
# APP_URL=https://your-domain
# GOOGLE_CLIENT_ID=<your web client id>
# DATA_DIR=/app/data

npm ci
npm run build
npm start
```

With Docker:

```bash
docker build -t muse-video .
docker run -d --name muse-video \
  -p 8788:8788 \
  -v muse-video-data:/app/data \
  -e KEY_ENCRYPTION_SECRET="$(openssl rand -hex 32)" \
  -e GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com" \
  -e APP_URL="https://your-domain" \
  muse-video
```

Production notes:

- **Persist `/app/data`** (or `DATA_DIR`). It contains the SQLite database, encrypted keys, uploads and rendered videos. Losing it loses accounts and clips.
- **Set a strong, stable `KEY_ENCRYPTION_SECRET`.** Changing it makes previously stored API keys undecryptable.
- **Use HTTPS.** Production session cookies are marked `Secure` when `APP_URL` starts with `https://`.
- **Put a reverse proxy in front** (Caddy, nginx, Traefik) for TLS and serve the app at your domain. Allow request bodies of at least 16 MB (reference images are up to 8 MB for Gemini, 6 MB for CLōD and 5 MB for Zhipu before base64 encoding) and set generous proxy read timeouts (at least 17 minutes) because a provider call can wait for Zhipu, CLōD or Gemini polling/rendering. The server trusts the first proxy hop (`trust proxy`).
- **Run a single app instance.** The job queue and render workers are in memory, and storage is local SQLite/files. Scaling horizontally would require a shared queue, shared storage and a database server.

## Limitations & Notes

- **Three fixed models:** `cogvideox-flash`, `clod/ltx-2p5` and `gemini-omni-1.2-flash`. No arbitrary model IDs are exposed.
- **Zhipu free track is silent and fixed:** 5 seconds, 1080p, no audio; prompt up to 512 characters; JPEG/PNG up to 5 MB. Zhipu account eligibility and free-model rate/concurrency limits apply.
- **CLōD free track is limited and fixed:** 3 free videos per day (reset 00:00 UTC), 5 or 10 seconds, 720p, with sound; prompt up to 2,000 characters; JPEG/PNG up to 6 MB. The public CLōD model catalog does not mark LTX 2.5 as a free model, so free-allowance eligibility for video should be verified live; the adapter maps `free_requests_exhausted` to a clear daily-limit error.
- **Zhipu and CLōD API compatibility is unverified live:** the adapters follow the published schemas and have unit tests with mocked HTTP, but they have not been exercised against real keys. Verify live before relying on production free-track generation.
- **In-memory queue:** if the server restarts, running clips are marked failed with a retry hint and queued clips are re-enqueued. There is no resume of an in-flight provider call.
- **Estimates, not invoices:** Gemini costs are calculated from published per-second rates and may differ slightly from Google's token-based billing. Zhipu's free model has no per-clip charge and CLōD's free allowance costs $0. Provider bills/limits are authoritative.
- **No owner-paid usage:** generation fails with a clear setup/key message if the selected provider has no connected key.
- **Placeholder media assets:** the branding and sample videos/images under `public/` were downloaded from `muse-video.co` for this implementation. Replace or license them before a public commercial launch.

## Testing

```bash
npm test
npm run typecheck
npm run build
```

The API suite covers public config, authentication, CSRF origin blocking, separate provider-key encryption and redaction, provider input validation (Zhipu and CLōD duration/resolution/prompt/image rules), Gemini, Zhipu and CLōD text-to-video, image-to-video, retry on the same provider, zero-cost free-track accounting, range-enabled media delivery, key removal isolation, delete and account deletion using the mock providers. Adapter unit tests cover Zhipu payload/fallback and CLōD payload, key validation, polling, signed-URL/content download and free-allowance errors.

Manual browser QA should cover all three providers: provider switching, Zhipu free track with 5s/1080p silent only, CLōD 5/10s 720p with sound and 3/day badge, Gemini 5–15s and audio, prompt/image limits, key banners/tabs, per-provider History metadata and retry, pricing/FAQ links, and mobile overflow at 390 px. Generated Gemini files are H.264/AAC MP4s; Zhipu output is expected to be silent MP4; CLōD LTX 2.5 output includes audio. Playback requires standard browser codecs.
