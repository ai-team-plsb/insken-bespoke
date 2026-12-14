# INSKEN AI layer

A local copy of insken.gov.my with an AI assistant added on top. `server.mjs` proxies the real site, caches each page in `site-cache/`, and injects `widget.js` into every page. The widget adds a floating chat bubble, plus inline sections on the BisKaunselor, Program and Direktori pages.

No `npm install` is needed. There are no dependencies.

## Requirements

- Node.js 20.12 or newer (the server reads `.env` with `process.loadEnvFile`)
- Internet access, because pages are fetched from insken.gov.my the first time they are opened
- Any LLM endpoint that speaks the **OpenAI Chat Completions API**

## Running the application

```bash
git clone https://github.com/ai-team-plsb/insken-bespoke.git
cd insken-bespoke
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
# edit .env and fill in OMNIROUTE_URL, OMNIROUTE_API_KEY and OMNIROUTE_MODEL (see below)
node server.mjs
```

Then open `http://localhost:3000/home/` in your browser. Stop the server with `Ctrl+C`.

On startup the console prints which endpoint and model it is using, and whether an API key is set, for example:

```
http://localhost:3000/home/  (AI via https://api.openai.com/v1, model gpt-4o-mini, key set)
```

If it says `key MISSING`, check that `.env` is in the project folder and has `OMNIROUTE_API_KEY` set. To use another port, set `PORT` in `.env`. The first visit to each page is slower because it is fetched from insken.gov.my and then cached in `site-cache/`.

## Configuring the AI model

The author runs the AI through their own OmniRoute gateway, which is why the variables are named `OMNIROUTE_*`. **OmniRoute is not required.** The server only sends a standard `POST {OMNIROUTE_URL}/chat/completions` request with a Bearer token, so any OpenAI-compatible provider works.

| Variable | Meaning |
|---|---|
| `OMNIROUTE_URL` | Base URL of the API, up to `/v1` (do not include `/chat/completions`) |
| `OMNIROUTE_API_KEY` | Your API key, sent as `Authorization: Bearer <key>` |
| `OMNIROUTE_MODEL` | The model name your provider expects |
| `PORT` | Local port (default `3000`, `3001` in public mode) |
| `LLM_TIMEOUT_MS` | Time limit for each AI request (default `15000`); a request that runs out of time is retried once |
| `PUBLIC_MODE` | `true` = AI API only, with CORS and a rate limit (for the Pages demo) |
| `ALLOWED_ORIGIN` | CORS origin in public mode (default `https://luqmanhakimmdshani.github.io`) |

Example `.env` values:

```ini
# OpenAI
OMNIROUTE_URL=https://api.openai.com/v1
OMNIROUTE_API_KEY=sk-...
OMNIROUTE_MODEL=gpt-4o-mini

# Anthropic Claude (OpenAI-compatible endpoint)
OMNIROUTE_URL=https://api.anthropic.com/v1
OMNIROUTE_API_KEY=sk-ant-...
OMNIROUTE_MODEL=claude-sonnet-5-5

# Google Gemini (OpenAI-compatible endpoint)
OMNIROUTE_URL=https://generativelanguage.googleapis.com/v1beta/openai
OMNIROUTE_API_KEY=AIza...
OMNIROUTE_MODEL=gemini-2.5-flash

# OpenRouter (many models behind one key)
OMNIROUTE_URL=https://openrouter.ai/api/v1
OMNIROUTE_API_KEY=sk-or-...
OMNIROUTE_MODEL=openai/gpt-4o-mini

# Local model with Ollama (no key needed; any non-empty value is fine)
OMNIROUTE_URL=http://localhost:11434/v1
OMNIROUTE_API_KEY=ollama
OMNIROUTE_MODEL=llama3.1

# OmniRoute / LiteLLM / any other gateway
OMNIROUTE_URL=http://localhost:20128/v1
OMNIROUTE_API_KEY=<gateway key>
OMNIROUTE_MODEL=auto
```

Use only one block at a time. Check your provider's documentation for the current model names.

### Notes on choosing a model

- The prompts and knowledge base are in Bahasa Melayu, so pick a model that handles Malay well.
- Most features ask the model to return JSON. Small or weak models sometimes return text that is not valid JSON. The server retries once and then shows an error. If this happens often, use a stronger model.
- Each request times out after 15 seconds (see `llm()` in `server.mjs`). Raise that value if your provider or local model is slower.
- If your provider does not use the `/chat/completions` request shape (for example, Anthropic's native `/v1/messages`), either use its OpenAI-compatible endpoint or edit the `llm()` function in `server.mjs`. It is the only place the AI is called.

## AI endpoints

All of them are served by `server.mjs` and called by `widget.js`:

| Path | Purpose |
|---|---|
| `/__ai/chat` | Floating chat assistant |
| `/__ai/match` | Matches a business to BisKaunselor coaches |
| `/__ai/health` | Business health check (BisKaunselor page) |
| `/__ai/plan` | Program suggestions (Program page) |
| `/__ai/partners` | Finds partners in the entrepreneur directory |

## Public demo (GitHub Pages + ngrok)

Live at https://luqmanhakimmdshani.github.io/insken-prototype-demo/ (repo `luqmanhakimmdshani/insken-prototype-demo`, built into `publish/dist`).

```bash
node publish/build-pages.mjs                         # static copy of the pages you have opened locally -> publish/dist
git -C publish/dist add -A && git -C publish/dist commit -m "Rebuild" && git -C publish/dist push
powershell -File publish/start-public.ps1            # public-mode API on :3001 + ngrok tunnel
```

The build crawls the local proxy from `/home/`, so it only includes pages that are already in `site-cache/`; open a page locally first to add it. `start-public.ps1` points `publish/dist/__ai/config.js` at the tunnel and pushes it. It needs ngrok and OmniRoute running. Close its two windows to take the AI offline; the pages keep working. The free ngrok domain is shared with the eROY and Graph RAG demos, so only one of them can be online at a time.

## Files

| File | Purpose |
|---|---|
| `server.mjs` | Proxy, cache, prompts, knowledge base and AI API |
| `widget.js` | Front-end widget injected into every page |
| `coaches.json` | BisKaunselor coach list (used by the knowledge base and matching) |
| `directory.json` | Entrepreneur directory (used by partner search), with full profile text and own-website info |
| `crawl-directory.mjs` | Refreshes `directory.json` from insken.gov.my profiles and the businesses' own websites. Run `node crawl-directory.mjs` (add `--force` to re-crawl everything) |
| `.env.example` | Configuration template |
| `site-cache/` | Created automatically. Holds cached pages from insken.gov.my. Delete it to re-fetch. |

The knowledge base (`KB` in `server.mjs`) was scraped from insken.gov.my in November 2026. Update it by hand if programs or dates change.
