# Habinest | Architecture and interview guide

**The short answer.** Habinest helps people find paying guest accommodation and helps owners manage it. React presents the listings. Express owns accounts, permissions and writes. FastAPI interprets chat and recommends properties. The AI can propose an action, but the app validates the session and asks the user to confirm before making a change.

[Home](README.md) · [Run locally](setup.md) · [Deploy](deployment.md) · [Editable diagrams](diagrams)

Open [Excalidraw](https://excalidraw.com), choose **Open**, and select a numbered `.excalidraw` file from [diagrams](diagrams). The drawings contain no keys or customer records.

## 1. Follow one request

![Renter journey from search to saved bookmark](diagrams/02-renter.png)

A renter opens `/filter` and types “cheapes pg for woman.” The assistant already has a category. It asks about the area. “Anywhere” changes the area preference and preserves the rest. In the test catalog, two women's properties tied at ₹6,000. Both cards appeared. The price and count are examples, not constants.

If the renter asks “What is a bookmark?”, Gemini explains it. If they then say “Save the first one,” the UI resolves the first card from the most recent results. Without chat results, it uses the page list. “Bookmark a PG” without a clear target prompts a choice. A guest sees login and registration links. A signed-in renter sees the property and a confirmation. Express verifies the JWT and saves that listing ID in the user's bookmarks.

| Person | Entry points | Capabilities |
|---|---|---|
| Guest | `/`, `/filter`, `/:id`, `/map` | Browse, filter, chat, compare and read reviews. The assistant lives on Find PGs and owner listings, not the homepage. |
| Renter | `/register`, `/login`, `/welcome`, `/profile`, `/bookmarks` | Save or remove a listing, request a visit and submit or replace their review. |
| Owner | `/pg-list`, `/owner-form`, `/update-pg/:id`, `/visits` | Create and edit listings, inspect requests for owned properties. The regular UI supports deletion. The assistant does not delete. |

A visit request records a date and contact details. The schema has no confirmed appointment state. Reset chat clears local conversation and pending choices. It does not log out, undo a completed save or delete database records.

## 2. Why this architecture

![Cloud architecture and request flow](diagrams/01-cloud.png)

| Decision | Benefit | Trade-off |
|---|---|---|
| Bundle React, Express and FastAPI in one Cloud Run image | One HTTPS origin, simpler cookies and one serverless deployment | Node and Python share memory, startup and scaling. A Python exit stops the container. |
| Keep writes in Express | Existing controllers enforce permissions for both UI and AI | Action forms must agree with the controller contracts. |
| Keep Atlas and Cloudinary | Existing accounts, photos and listing data stay in place | Static outbound networking adds idle cost. |
| Keep vectors in memory | Exact search is simple for a small catalog and avoids a managed vector service | Cold starts rebuild the index and each instance has its own cache. |
| Let Gemini choose from live rows | A global minimum or tie can be missed by a semantic top-k search | Larger catalogs increase context cost. Eventually shortlist in the database and verify global minimums separately. |

**Deployment path.** Cloud Build builds the root Dockerfile and pushes to Artifact Registry. Cloud Run starts Express on port 8080. Express serves the React build, routes `/api/*` and forwards two AI endpoints to Uvicorn at `127.0.0.1:8122`. FastAPI reads listings back through Express. Cloud Run uses a service account to read mounted Secret Manager files. Outbound requests use Direct VPC egress and Cloud NAT. Atlas allows the reserved address. Cloudinary stores photos and Nominatim geocodes addresses.

**Local difference.** Vite on 5173 proxies to Express on 8121 and FastAPI on 8132. The cloud wrapper's AI rate limit is local to each Cloud Run instance and does not apply to Vite. The older Kubernetes manifests and Vertex/GCS path remain in the repo. Neither serves the deployed default.

## 3. What the AI actually does

### Conversational path

![AI decision flow](diagrams/05-ai.png)

1. `Assistant.jsx` posts `agent: true` to `/v1/ask`. It sends the message, up to ten recent search turns, ordered property names and a pending action if clarification is in progress. The browser holds session state.
2. `main.py` loads the public catalog. `catalog.py` validates and projects only ID, name, address, rent, sharing and gender. The catalog is checked on demand after a five-second cache window. There is no background indexing job.
3. A LangChain `RunnableLambda` calls `rag.plan`. Gemini 3.1 Flash-Lite returns structured JSON with an action, position, preferences and goal. It can answer a help question, request missing information or propose a tool. A second generation is needed only for recommendations.
4. The application respects Gemini's category interpretation and checks an explicitly recognized locality against actual addresses. Gemini chooses from the remaining rent-sorted rows and explains trade-offs. Returned row numbers are checked and mapped back to canonical listing IDs. A card's rent and address come from MongoDB.
5. For a write, React opens an action form instead. The model has no database credentials or unrestricted HTTP tool. The browser sends the confirmed form to the same Express route used by manual actions. The server verifies identity and ownership. Forms keep visit contact fields out of the recommendation prompt. Anything typed directly into chat may still reach Gemini.

**Example of a preference** — “Privacy matters more than price” can favor a single room. If the requested area has only shared rooms, the assistant should explain the limitation and ask before changing areas. It cannot verify safety, availability, amenities or actual commute times from these fields. Model output is probabilistic. The locality check is text matching, not a distance calculation.

### Vector search and LangChain

The distinction matters in an interview. The main chat prepares the FAISS index, but **Gemini chooses cards from the eligible catalog**. The vector ranking path is separately available through `/v1/search` and non-agent `/v1/ask`.

| Component | Actual responsibility |
|---|---|
| `RunnablePassthrough` | Carries the original validated query through the non-agent chain. |
| `RunnableParallel` | Produces a state with `query` and `sources`. The two branches preserve input and run retrieval. |
| `RunnableLambda(retrieve)` | Wraps the Python retriever. It handles explicit IDs, budget, sharing, locality, simple language filters and ranking. |
| `RunnableLambda(respond)` | Pipes state to the answer function. It checks numeric citations and can fall back to listing-based text. |
| `RunnableLambda` in agent mode | Wraps the separate Gemini planner. The browser coordinates action execution, without a LangChain AgentExecutor. |

Voyage's `voyage-4-lite` embeds public listing text without IDs, up to 64 documents per batch, into 256 numbers. The LangChain pipe operator joins the parallel and response steps. The code normalizes vectors and uses `faiss.IndexFlatIP`. For unit vectors the inner product equals cosine similarity. Identical documents reuse cached vectors. Changed text is re-embedded and a new index is assembled. Deleted rows disappear after refresh. Query vectors have a 128-entry cache. Changes to a photo alone do not change the text embedding.

Provider calls use `httpx` directly through Voyage `POST /v1/embeddings` and Gemini `POST /v1beta/models/{model}:generateContent`. LangChain Core orchestrates functions. There is no LangFuse, LangSmith tracing, hosted vector database or fine-tuning in this flow.

## 4. MongoDB data model

![MongoDB collections and embedded documents](diagrams/04-data.png)

MongoDB stores documents rather than relational tables. Three connection strings allow separate databases. All three top-level models have an ObjectId `_id` and timestamps `createdAt` and `updatedAt`. Mongoose can add `__v`. The live launcher disables automatic collection and index creation. Verify indexes separately when provisioning a new database.

| Collection | Fields and relationships |
|---|---|
| `users` via `USER_MONGO_URL` | `name` string, `email` string, `phone` number, `password` bcrypt hash, `type` user/admin/owner, `refreshToken` string array, `bookmarks` and `myPg` arrays of listing ObjectIds. Schema declares unique name, phone, email and password. |
| `data` via `LISTING_MONGO_URL` | Model `Listings` explicitly uses collection `data`. Unique `name`, `address`, numeric `priceRange` per month, `sharingType`, `gender` Gents/Women/Coliving, `photo` URL, `location` and embedded `ratings`. |
| `location` inside a listing | GeoJSON Point with coordinates in longitude, latitude order. The schema declares a 2dsphere index. |
| `ratings[]` inside a listing | `user` is the reviewer's name, `rating` number 0–5, `comment` text and `createdAt`. Posting again under the same name updates that entry. |
| `visits` via `VISIT_MONGO_URL` | `pgId` references `data._id`, plus `name`, `email`, numeric `phone` and string `date`. Owners see requests whose `pgId` belongs to their `myPg` list. |

Bookmarks are references, not copied properties. Ownership is stored on the user. Cross-database references are resolved in application code. There is no automatic foreign-key cascade. A future version should use stable user IDs for reviews, store phone numbers as strings and add an explicit visit status.

## 5. API map

![API sequence for saving a PG](diagrams/06-api.png)

Use the same origin as the UI. `:id` means a listing ObjectId. Protected routes accept the access-token cookie or a Bearer token. Registration and login are public. Do not place tokens in browser URLs.

| Method and path | Access | Request or outcome |
|---|---|---|
| POST `/api/user/register` | Public | name, email, phone, password, type |
| POST `/api/user/login` | Public | email and password. Issues token cookies. |
| POST `/api/user/refresh-token` | Refresh cookie | Refresh the session |
| POST `/api/user/logout` | Signed in | Clear session cookies |
| GET `/api/user/` | Signed in | Current profile |
| PATCH `/api/user/updateAccountName`, `/api/user/updateAccountEmail`, `/api/user/updateAccountPhone` | Signed in | Send name, email or phone respectively |
| PATCH `/api/user/updatePassword` | Signed in | oldPassword and newPassword |
| GET `/api/pg` | Public | Optional name, address, minPrice, maxPrice, gender and sharingType |
| GET `/api/pg/:id` | Public | One listing |
| GET `/api/pg/owner-pgs` | Owner | Own listings |
| POST `/api/pg` | Owner | Multipart name, address, priceRange, sharingType, gender and photo |
| PUT `/api/pg/:id` | Owning user with owner role | Multipart changed fields, optional photo |
| DELETE `/api/pg/:id` | Signed in, ownership checked | Delete and remove owner reference |
| GET `/api/bookmarks`, `/api/bookmarks/status/:listingId` | Signed in | Saved records or saved status |
| POST `/api/bookmarks/add`, `/api/bookmarks/remove` | Signed in | JSON with listingId |
| GET `/api/ratings/:id`, `/api/ratings/average/:id` | Public | Reviews or average |
| POST `/api/ratings/:id` | Signed in | rating and comment |
| POST `/api/visits/book/:id` | Signed in | name, email, phone and date |
| GET `/api/visits/show` | Owner | Requests for owned listings |
| POST `/v1/search` | Public | question and optional max_rent, sharing_type, location, listing_ids and limit. Returns sources. |
| POST `/v1/ask` | Public | Adds agent, history, visible and pending. Returns an answer and sources or an action proposal. |
| GET `/healthz`, `/readyz` | FastAPI only | Process health and index readiness. These are internal on Cloud Run. |

**Known limitation.** The refresh-token controller references a user method named `isRefreshTokenValid` that is absent from the current model. Treat automatic refresh as unverified. Sign in again after expiry and address that method before depending on long-lived sessions.

### Example request

```json
{
  "agent": true,
  "question": "Anywhere",
  "history": [
    {"question": "Cheapest PG for a woman", "answer": "Which area suits you?"}
  ]
}
```

## 6. Interview questions worth rehearsing

**How do you prevent a hallucinated booking?** Gemini proposes a visit. Only a successful authenticated POST creates a record. The UI calls it a request because an owner hasn't confirmed the appointment.

**Why did the original chatbot show men's rooms?** It ranked low rents before correctly interpreting the singular “woman.” The revision resolves the conversation first, narrows eligible rows and builds cards from the selected records. Tests cover the typo, follow-up area and matching IDs.

**What fails when the service scales to zero?** Persistent records and photos remain in Atlas and Cloudinary. Process-local vectors and caches disappear. A cold instance reconnects, waits for FastAPI and recreates vectors on demand.

**What would you change for 100,000 listings?** Push structured constraints into indexed database queries, retrieve semantic candidates from a durable index, and compute minimum prices and ties with database aggregation. Give Gemini a bounded set of evidence and measure relevance, latency and cost before changing the model.

