# 🏡 Habinest

**Find a paying guest (PG) room by filtering, browsing a map, or just asking.** Habinest helps renters discover and save PG accommodation and helps owners manage their listings and visit requests.

### [▶ Open the live app](https://habinest-1072401835926.us-central1.run.app/filter)

The first load can take up to a minute while the server wakes up.

| Guide | Read it to |
|---|---|
| 📐 [Architecture](architecture.md) | Understand the design, AI flow, data model and full API, with interview questions |
| 💻 [Local setup](setup.md) | Run the app on your computer and test a change |
| 🚀 [Deployment](deployment.md) | Release to Google Cloud Run, verify and roll back |

**On this page:** [Features](#features) · [Architecture](#architecture) · [User journeys](#user-journeys) · [AI assistant](#ai-assistant) · [Data model](#data-model) · [Quick start](#quick-start) · [Release pipeline](#release-pipeline) · [Contributing](#contributing)

## Features

| Who | What they can do |
|---|---|
| **Guest** | Browse, filter by rent, area, sharing and gender category, view the map, read reviews and chat with the assistant |
| **Renter** | Save listings, request a visit and leave a review |
| **Owner** | Create and edit listings, upload photos and see visit requests for their own properties |

The assistant can propose an action such as saving a listing. The app checks the session and asks for confirmation before anything changes.

## Architecture

One Cloud Run container serves the React build, the Express API and a private FastAPI service for AI.

![Cloud architecture: the browser calls Express on Cloud Run, which serves React, forwards AI requests to FastAPI, and reaches external services through Cloud NAT](diagrams/01-cloud.png)

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Leaflet |
| Backend | Node.js, Express, Mongoose, JWT, bcrypt |
| AI | FastAPI, LangChain Core, Gemini, Voyage AI embeddings, FAISS |
| Data | MongoDB Atlas, Cloudinary photos, Nominatim geocoding |
| Hosting | Docker, Cloud Build, Artifact Registry, Cloud Run, Secret Manager |

[Why it is built this way →](architecture.md#2-why-this-architecture)

## User journeys

### Renter: find a PG and save it

![Renter journey: search by filters or chat, view matches, sign in if needed, confirm and save the bookmark](diagrams/02-renter.png)

### Owner: manage a property or review visits

![Owner journey: sign in as an owner, then create a listing, edit an owned listing, or view visit requests](diagrams/03-owner.png)

## AI assistant

Gemini works out what the user wants, asks a follow-up if needed, and chooses from live listings. Vector search with Voyage AI and FAISS is a separate ranking path.

![AI decision flow: the Gemini planner routes a message to an action, a help answer or a listing search, with vector retrieval as a separate path](diagrams/05-ai.png)

<details>
<summary><b>See every API call when a renter saves a PG</b></summary>

![API sequence between the renter, React, FastAPI, Gemini, Express and MongoDB when a bookmark is saved](diagrams/06-api.png)

</details>

[How the AI works →](architecture.md#3-what-the-ai-actually-does) · [API map →](architecture.md#5-api-map)

## Data model

![MongoDB data model: users, listings and visits collections, with location and ratings embedded in listings](diagrams/04-data.png)

[Field details →](architecture.md#4-mongodb-data-model)

## Quick start

You need Node.js 22.13+, Python 3.11 and PowerShell. Demo mode uses a temporary database with sample listings, so you don't need any accounts or keys to browse.

```powershell
git clone https://github.com/SaiBharadwaja570/habinest-project.git
cd habinest-project
npm --prefix backend ci
npm --prefix frontend ci
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ai-backend/requirements.txt
node local.mjs --demo
```

Then open <http://127.0.0.1:5173/filter>. To turn on conversational search or connect your own database, follow the [setup guide](setup.md). Settings are listed in [`habinest.env.example`](habinest.env.example). Never commit a filled-in copy.

## Project structure

```text
habinest-project/
├── frontend/             React app
├── backend/              Express API and Cloud Run entry point
├── ai-backend/           FastAPI assistant and vector search
├── diagrams/             Diagram images and editable Excalidraw files
├── local.mjs             Starts all three services locally
├── Dockerfile            Builds the single production image
├── habinest.env.example  Settings template
├── architecture.md
├── setup.md
└── deployment.md
```

## Release pipeline

![Release pipeline: build and package, start a Cloud Run revision, verify it, and roll traffic back if checks fail](diagrams/07-release.png)

[Release commands →](deployment.md)

**Editing the diagrams:** download an `.excalidraw` file from [`diagrams/`](diagrams) and open it at [excalidraw.com](https://excalidraw.com).

## Contributing

1. Fork the repository and create a branch: `git checkout -b feature/your-feature`
2. Make your change and run the [checks in the setup guide](setup.md#5-change-test-and-build).
3. Review the diff for secrets, then open a pull request describing the change.

## Contact

Open an issue or email [Sai Bharadwaja](mailto:saibharadwaja1906@gmail.com).
