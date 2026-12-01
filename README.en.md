# readwise-reading-page

English · [中文](README.md)

An hourly-updated "Now reading" page for [Bear Blog](https://bearblog.dev) (or any website), built from your [Readwise Books](https://readwise.io/books) data and a Cloudflare Worker.

**Live example: <https://pens.me/reading/>**

![Screenshot of the pens.me reading page](docs/screenshot.png)

## What it shows

1. **正在读 / Currently reading** – the book you read most recently: cover, title, author, progress bar, start date, last read time, plus the other books you're reading.
2. **本月热度图 / Monthly heatmap** – one square per day, GitHub-style, shaded by minutes read; hover or tap shows minutes and books. Summary: "read X days this month, X h X min".
3. **最近五本 / Recent five** – currently reading and recently finished books, newest activity first, with progress or finish date.
4. **最近的笔记 / Latest note** – the single most recent highlight from a book already in your Readwise Books library (not from the rest of your Readwise account, so newsletter or blog highlights are left out), shown with the cover in the site's blockquote style.
5. **年度小结 / Year in review** – books finished, total time, reading days, longest streak.

Follows light/dark mode, works on mobile, and has sensible empty states when data is sparse.

## Design approach

- **Why a Cloudflare Worker + KV + hourly cron instead of rewriting the Bear page?** The Bear page is edited once and only contains a `<div>` and a `<script>`. A Worker pulls Readwise every hour, condenses everything into one JSON document in KV, and the page renders it in the browser. No daily edits in the Bear dashboard, and no RSS noise.
- **The token stays server-side.** Your Readwise personal access token is a Worker secret. Browsers only receive the condensed public data (titles, progress, daily minutes).
- **Why the public feed token isn't enough.** The Readwise Books public feed only exposes titles, shelves, dates and yearly totals. It has no progress, no sessions and no per-day stats, so there would be no progress bar, no "last read" and no heatmap. The Worker therefore uses the full API with a personal access token.
- **Latest note is library-only.** The Readwise Books API has no highlights list. The Worker walks the classic highlights API (`/api/v2/highlights/`) newest first and keeps the first highlight whose parent title exactly matches a book in your Readwise Books library. EPUB table-of-contents markers (`.h1`, `epub-toc-`) are skipped. `category=books` alone is not used, so manual imports and other sources cannot sneak in.
- **Covers.** Self-uploaded EPUBs usually have `product: null` in the Books API, so there is no `cover_url`. The same file is also a Readwise Reader document, and Reader extracts the EPUB's embedded cover into the document's `image_url` (a public, CORS-enabled image URL). Each day the Worker lists your Reader EPUB and PDF documents and matches them to books by exact title, then falls back to the catalog `product.cover_url`, then to "same author + uploaded within 20 minutes". Only if all fail does the page draw a placeholder cover. New books pick up covers automatically.
- **Time zones.** "Today", the current month and streaks use the configured zone (default `Asia/Shanghai`); Readwise's per-day stats use each session's local date. Displayed times use the same zone.

## Data flow

```mermaid
flowchart LR
  subgraph Readwise
    A[Books API<br/>books · sessions · stats]
    B[Reader API<br/>EPUB/PDF image_url]
  end
  C[Cloudflare Worker<br/>hourly cron]
  D[(KV<br/>reading.json)]
  E[Bear page<br/>div + reading.js]
  A -- personal token --> C
  B -- personal token --> C
  C -- writes payload --> D
  E -- GET /reading.json --> D
  E -. cover images .-> F[Readwise image CDN]
```

## Deploy

You need a Cloudflare account (free plan is fine), Node.js 18+, and a Readwise account with Readwise Books.

```bash
git clone https://github.com/happyokay/readwise-reading-page.git
cd readwise-reading-page
npm install

# 1. Log in to Cloudflare
npx wrangler login

# 2. Create the KV namespace and paste its id into wrangler.toml (<YOUR_KV_NAMESPACE_ID>)
npx wrangler kv namespace create READING

# 3. Edit ALLOWED_ORIGINS (your blog's origin), TIMEZONE and crons in wrangler.toml

# 4. Set two secrets
npx wrangler secret put READWISE_TOKEN   # from https://readwise.io/access_token
npx wrangler secret put REFRESH_KEY      # any random string, e.g. openssl rand -hex 24

# 5. Deploy
npx wrangler deploy

# 6. Pull data now (afterwards it refreshes hourly); REFRESH_KEY is the value from step 4
export REFRESH_KEY=...
curl -X POST -H "X-Refresh-Key: $REFRESH_KEY" https://readwise-reading.<your-subdomain>.workers.dev/refresh
```

Open `https://readwise-reading.<your-subdomain>.workers.dev/reading.json` – if you see JSON, you're done.

Local development: copy `.dev.vars.example` to `.dev.vars`, fill it in, and run `npm run dev`.

## Embed in Bear Blog

1. Bear dashboard → Pages → New page, slug `reading`, title of your choice.
2. Paste [`examples/bear-page.html`](examples/bear-page.html) as the body and replace `YOUR-WORKER` with your Worker host. (Bear only allows `<script>` in the body on upgraded blogs.)
3. Optional: add `[在读](/reading/)` to your nav – see [`examples/bear-nav.txt`](examples/bear-nav.txt).

Any other site works the same way: one `<div id="rw-reading">` plus `<script src=".../reading.js" defer>`.

## Endpoints

| Path | Description |
| --- | --- |
| `GET /reading.json` | Page data; CORS per `ALLOWED_ORIGINS`; cached 10 minutes |
| `GET /reading.js` | Renderer (styles included) |
| `GET /status` | Time and result of the last refresh |
| `POST /refresh` | Refresh now; requires the `X-Refresh-Key` header |

## Customization

- **Allowed origins**: `ALLOWED_ORIGINS` in `wrangler.toml`, comma-separated, supports wildcards like `https://*.bearblog.dev`; `*` allows all.
- **Time zone**: `TIMEZONE`, any IANA zone name.
- **Schedule**: `[triggers] crons`, in UTC. Default `0 * * * *` (every hour, on the hour).
- **Colors**: by default the page follows your theme's `--link-color`, `--line-color`, `--soft-fill`, `--muted-color` etc. Override with `--rw-brand` / `--rw-brand-2` – see [`examples/colors.css`](examples/colors.css). Defaults: purple `#59256a`, gold `#c5a56e`.
- **Data URL**: `<div id="rw-reading" data-src="...">`; if omitted, `reading.json` next to `reading.js` is used.

## Limitations

- The Readwise Books API is marked experimental and may change.
- Heatmap and yearly minutes come from Readwise's own daily stats, which skip very short sessions or ones without progress. "Last read" uses all sessions, so a book can look recently read on a day with no colour.
- Private books are never shown.
- The fallback cover match (same author + close upload time) can occasionally pick the wrong edition, especially if you renamed the book in Reader.
- New reading usually appears within about an hour; on the 1st of a month the page shows the previous month until the first hourly run.
- UI text is currently Chinese.

## License

[MIT](LICENSE) © happy xiao
