# Speak-to-Post

A voice-first X (Twitter) publishing app. Speak a raw, rambling thought → it's
transcribed → an LLM **editor** tightens it _in your own voice_ → you review/edit
→ post now or schedule it. The AI cleans and structures; it never rewrites you
into generic "viral" content.

## Stack

- **Next.js 16** (App Router) · TypeScript · Tailwind v4 · shadcn/ui (base-nova) — deploy on Vercel
- **STT:** Deepgram (prerecorded upload) behind `STTProvider`
- **LLM:** OpenRouter via Vercel AI SDK v6 (`generateText` + `Output.object`) behind `LLMProvider` — default model `anthropic/claude-sonnet-4.5`
- **DB:** Neon Postgres via Prisma 6
- **Publishing:** Blotato wrapper behind `PublishProvider` (raw X API swappable later)
- **Scheduler:** Upstash QStash (one-off delayed messages) + Postgres queue
- **PWA:** hand-rolled service worker + Web App Manifest + IndexedDB offline capture

The three providers live behind interfaces in `lib/providers/{stt,llm,publish}` and
are selected by env (`STT_PROVIDER`, `LLM_PROVIDER`, `PUBLISH_PROVIDER`).

## Setup

```bash
pnpm install
cp .env.example .env        # fill in the keys below
pnpm db:generate
pnpm db:migrate             # creates tables (needs DATABASE_URL/DIRECT_URL)
pnpm db:seed                # operator user + 5 seed topics
pnpm dev
```

### Environment

| Var | Needed for | Notes |
|---|---|---|
| `DATABASE_URL` / `DIRECT_URL` | DB (Phase 1+) | Neon pooled + direct URLs |
| `DEEPGRAM_API_KEY` | transcription | record → transcript |
| `OPENROUTER_API_KEY` | rewrite engine | the core "editor in your voice" step |
| `OPENROUTER_MODEL` | rewrite engine | defaults to `anthropic/claude-sonnet-4.5` |
| `BLOTATO_API_KEY` | publishing | post-now / scheduled publish |
| `BLOTATO_TWITTER_ACCOUNT_ID` | publishing | optional; auto-resolved if unset |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | scheduling | from the Upstash console |
| `APP_URL` | scheduling | public URL QStash calls back (`/api/scheduler/run`) |
| `OPERATOR_EMAIL`, `APP_TIMEZONE`, `SESSION_SECRET` | app | single operator identity |
| `X_PREMIUM` | char limits | `true` enables long-form posts |

The app boots with whatever is configured; each provider fails loudly only when
used without its key.

## How it works

1. **Record** (`/`) — pick a topic, tap/hold the mic (2+ min supported), or "type instead".
2. **Transcribe** — audio is POSTed to `/api/transcribe` (Deepgram); the transcript is editable so you can fix misheard terms.
3. **Rewrite** — `/api/rewrite` runs the editor prompt (preserves your phrasing, no viral patterns), enforces 280-char limits with one auto-tighten retry, and persists a `Recording` + `Draft`.
4. **Review** — inline-edit tweets, reorder/add/remove thread tweets, regenerate with a steering note ("shorter", "less hype"). Links auto-land in a **reply**, never the hook tweet.
5. **Publish** — _Post now_ or _Schedule_. Scheduling stores a `ScheduledPost` and enqueues a QStash message that calls `/api/scheduler/run` at the chosen time.
6. **Queue** (`/queue`) — scheduled / posted / failed posts; reschedule, cancel, retry, or remove.

### Never double-post

`publishScheduledPost` (`lib/publish.ts`) atomically claims a row
(`scheduled → publishing` via a conditional update), so an at-least-once QStash
delivery can't publish twice. Each post also carries an idempotency key
(`draftId:scheduledAtUtc`) passed to the provider.

## Local QStash testing

QStash can't reach `localhost`. For local scheduling:

```bash
npx @upstash/qstash-cli dev      # prints QSTASH_URL + signing keys
# set QSTASH_URL, QSTASH_TOKEN, QSTASH_CURRENT/NEXT_SIGNING_KEY in .env
```

In production, set `APP_URL` to the deployed URL so QStash can call back.

## Deploying to Vercel

- Add all env vars (Neon via the Vercel Marketplace integration auto-sets `DATABASE_URL`/`DIRECT_URL`).
- Set `APP_URL` to the production URL.
- `pnpm db:deploy` applies migrations.

## Notes / deviations from the original plan

- **Service worker:** the plan suggested Serwist, but Next 16 defaults to Turbopack and Serwist's SW build needs Webpack. We use a small framework-agnostic SW (`public/sw.js`) instead — same offline + installable outcome, no bundler coupling.
- **Prisma 6** is pinned (not 7) for a stable `prisma-client-js` generator.
- **PWA icons** are generated from `public/icon.svg` via `pnpm gen:icons` (resvg).

## Scripts

`pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm db:migrate` · `pnpm db:seed` ·
`pnpm db:studio` · `pnpm gen:icons`
