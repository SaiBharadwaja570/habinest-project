# Habinest | Local setup

Start here to run the app. Read [architecture.md](architecture.md) for the mental model and [deployment.md](deployment.md) to release a change.

## 1. Choose your data

| Mode | What you need | Where changes go |
|---|---|---|
| Demo | No accounts for basic browsing. Add development AI keys for conversational search. | Temporary MongoDB with eight examples. Restarting resets it. Photos and coordinates are placeholders. |
| Connected | A completed private `habinest.env` and Atlas network access | The databases in the file. The original owner's file points to **production**. |

**Use demo mode for sign-up, owner edits, bookings and reviews.** Connected mode can change real records and upload photos to Cloudinary. Never share a production MongoDB password or JWT signing secret just to show someone the app.

## 2. Install once

Use Node.js 22.13+ with npm, Python 3.11 (64-bit), and PowerShell. No Docker or Google login is required locally. Clone the repository, open the directory containing `local.mjs`, and run the following. The commands assume Windows. On macOS or Linux use `python3.11` and `.venv/bin/python`.

```powershell
npm --prefix backend ci
npm --prefix frontend ci
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ai-backend/requirements.txt
node local.mjs --demo
```

The first demo start downloads MongoDB. Once the backend is ready, open [Find PGs](http://127.0.0.1:5173/filter). Use **Ctrl+C** to stop the launcher before switching modes. Use the launcher from this package. Earlier GitHub checkouts used two separate files in Downloads.

## 3. Use one environment file

Copy `habinest.env.example` outside the repository. This is the only file a teammate needs to fill in. Keep the example blank. In a clean shell, use these commands once.

```powershell
$cfg = Join-Path $HOME "habinest.env"
if (Test-Path $cfg) { throw "Use the existing file or choose a new path." }
Copy-Item ./habinest.env.example $cfg -ErrorAction Stop
notepad $cfg
```

For a demo with AI, set only `GEMINI_API_KEY` and `VOYAGE_API_KEY` and run `node local.mjs --demo "$cfg"`. The Python client also supports the old `Downloads/habinest-ai.env` as a fallback. Demo data is temporary, but requests to AI providers are real. Without keys, use normal filters or basic text search.

For connected mode, allow your public IP as a single address in Atlas Network Access for each relevant cluster. Use a development database user limited to the intended databases. Point `$cfg` at your completed file, then run these commands.

```powershell
node local.mjs "$cfg" --check
node local.mjs "$cfg"
```

`--check` validates configuration presence and the Python executable. It does not contact providers. The launcher routes the file's values to the corresponding processes. Keep production variables out of the parent shell as child processes inherit shell variables.

### Settings at a glance

| Names | Purpose |
|---|---|
| `USER_MONGO_URL`, `LISTING_MONGO_URL`, `VISIT_MONGO_URL` | Full MongoDB URIs including each database name. URL-encode credentials. A wrong database name can look like an empty catalog. |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` | Two different random server-only strings. Generate each with `node -p "require('crypto').randomBytes(48).toString('hex')"`. Changing them invalidates existing tokens. |
| `ACCESS_TOKEN_EXPIRY`, `REFRESH_TOKEN_EXPIRY` | JWT lifetimes such as `1d` and `7d`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary account for listing photo uploads. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini Developer API key and model. The default is `gemini-3.1-flash-lite`. |
| `VOYAGE_API_KEY` | Embedding service key. Model and dimension are in `ai-backend/rag.py`. |
| `VITE_BACKEND_USER`, `VITE_BACKEND_PG`, `VITE_BACKEND_VISITS`, `VITE_BACKEND_RATINGS`, `VITE_BACKEND_BOOKMARKS` | Public relative URLs. The template matches both committed Vite environment files. Never put secrets in `VITE_*`. |
| `PORT` | Legacy `backend/index.js` only. The current launcher and Cloud Run use fixed internal ports. |

The launcher supplies `LIVE_CATALOG`, `LOCAL_LOOPBACK` and `DEMO_PORT`. The demo backend sets `LOCAL_DEMO`. Keep those flags out of production. Older Vertex, bucket and Kubernetes settings are unnecessary for this deployment.

## 4. Check it works

```powershell
(Invoke-RestMethod http://127.0.0.1:5173/api/pg).data.Count
Invoke-RestMethod http://127.0.0.1:8132/healthz
Invoke-RestMethod http://127.0.0.1:8132/readyz
```

Vite serves `5173` and forwards `/api` to Express on `8121` and `/v1` to FastAPI on `8132`. Readiness may call Voyage to index the catalog. The live snapshot had 50 properties. Future counts can change.

- **Guest** — filter by name, open a result and ask “Cheapest PG for a woman.” Reply “Anywhere.” Check that only women's properties appear. Reset chat and try another area.
- **Signed-in renter** — in demo mode, register and log in. Ask “Bookmark the first one.” Confirm the right name. Check Bookmarks. Try a visit request and cancel before submitting.
- **Owner** — register separately as an owner. Open `/pg-list`, create a listing, change its rent and confirm the result after five seconds. Another owner should see only their own properties and visit requests.

## 5. Change, test and build

| To change | Start here |
|---|---|
| Search page or cards | `frontend/src/pages/FilterListingPage.jsx` and `frontend/src/components/Assistant.jsx` |
| Actions and confirmations | `AssistantAction.jsx` and `OwnerAssistant.jsx` in the same components directory |
| Accounts, visits, listings | `backend/src/routes` → `controllers` → `models` |
| AI conversation and ranking | `ai-backend/main.py`, `rag.py`, `catalog.py` and `filters.py` |
| Routing and startup | `frontend/vite.config.js`, `local.mjs`, `backend/cloud.mjs` and the root `Dockerfile` |

Vite reloads UI edits. Restart the launcher for server code or configuration changes. Use a separate feature branch and review the staged diff for secrets before pushing.

```powershell
npm --prefix frontend run build
Push-Location ai-backend
..\.venv\Scripts\python.exe -m unittest discover -v
Pop-Location
```

The build produces `frontend/dist`. Unit tests cover retrieval, index refresh and guided search. Run the browser checks above as well. Pushing code alone does not deploy it.

**Troubleshooting** — For an occupied port, stop the previous launcher. For Atlas TLS errors, verify the network allowlist, cluster status and URI. For a 503, check both APIs and provider quotas. For a 429, wait a minute. If you see eight sample properties, check whether you started with `--demo`.

