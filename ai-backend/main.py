import os
import re
from threading import Lock
from time import monotonic
from typing import Annotated

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from catalog import rank, read_index
from cloud import Vertex
from filters import select
import httpx
import rag
from catalog import public_listings

app = FastAPI(title="Habinest listing assistant")
_lock = Lock()
_index = None
_loaded = 0.0


def index():
    global _index, _loaded
    with _lock:
        if _index is None or monotonic() - _loaded > (5 if os.getenv("LIVE_CATALOG") else 120):
            try:
                if os.getenv("LIVE_CATALOG"):
                    res = httpx.get(os.environ["LIVE_CATALOG"], timeout=5)
                    res.raise_for_status()
                    _index = {"mode":"local", "rows":[{"listing":item} for item in public_listings(res.json())]}
                else:
                    _index = read_index()
                _loaded = monotonic()
            except Exception:
                raise HTTPException(503, "Listing index unavailable. Run the catalog sync.")
        return _index


class Turn(BaseModel):
    question: str = Field(max_length=600)
    answer: str = Field(max_length=2000)


class Query(BaseModel):
    agent: bool = False
    pending: str = Field(default="", max_length=16)
    visible: list[Annotated[str, Field(max_length=500)]] = Field(default_factory=list, max_length=100)
    history: list[Turn] = Field(default_factory=list, max_length=10)
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    question: str = Field(min_length=1, max_length=600)
    max_rent: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    sharing_type: str | None = Field(default=None, max_length=80)
    location: str | None = Field(default=None, max_length=160)
    listing_ids: list[Annotated[str, Field(pattern=r"^[a-f0-9]{24}$")]] | None = Field(
        default=None, min_length=1, max_length=8)
    limit: int = Field(default=4, ge=1, le=8)


@app.get("/healthz")
def health():
    return {"status": "ok"}


@app.get("/readyz")
def ready():
    catalog = index()
    count = len(catalog["rows"])
    if count and os.getenv("LIVE_CATALOG") and all(rag.keys()):
        return {"mode":"faiss", "listings":count, "vectors":rag.prepare(catalog).ntotal}
    return {"mode": catalog["mode"], "listings": count}


def retrieve(q):
    catalog = index()
    if catalog["rows"] and os.getenv("LIVE_CATALOG") and all(rag.keys()):
        try:
            rag.prepare(catalog)
        except Exception:
            raise HTTPException(503, "Index refresh unavailable.")
    rows = [row for row in catalog["rows"]
            if (q.listing_ids is None or row["listing"]["_id"] in q.listing_ids)
            and (q.max_rent is None or row["listing"]["priceRange"] <= q.max_rent)
            and (not q.location or q.location.casefold() in row["listing"]["address"].casefold())
            and (not q.sharing_type or q.sharing_type.casefold() == row["listing"]["sharingType"].casefold())]
    rows, filtered, cheap = select(rows, q.question)
    vector = None
    if rows and catalog["mode"] == "vertex":
        try:
            vector = Vertex().embed(q.question, "RETRIEVAL_QUERY")
        except Exception:
            raise HTTPException(503, "Embedding service unavailable.")
    if q.listing_ids:
        positions = {key:i for i,key in enumerate(q.listing_ids)}
        matches = sorted((r["listing"] for r in rows), key=lambda s:positions[s["_id"]])
    elif rows and catalog["mode"] == "local" and all(rag.keys()):
        try:
            matches = rag.search(catalog, rows, q.question)
        except Exception:
            raise HTTPException(503, "Voyage embedding unavailable.")
    else:
        matches = rank(rows, q.question, vector)
    if cheap or (filtered and not matches):
        matches = [r["listing"] for r in rows]
    if q.listing_ids:
        ranked_ids = {item["_id"] for item in matches}
        matches.extend(row["listing"] for row in rows if row["listing"]["_id"] not in ranked_ids)
    matches = matches[:q.limit]
    return [{"citation": i, "path": "/" + item["_id"], **item}
            for i, item in enumerate(matches, 1)]


@app.post("/v1/search")
def search(q: Query):
    return {"sources": retrieve(q)}


@app.post("/v1/ask")
def ask(q: Query):
    if q.agent and all(rag.keys()):
        try:
            catalog=index()
            listings=sorted((r["listing"] for r in catalog["rows"]), key=lambda h:h["priceRange"])
            if listings and os.getenv("LIVE_CATALOG"):
                try:
                    rag.prepare(catalog)
                except Exception:
                    import logging
                    logging.warning("Vector refresh delayed; using live records")
            return RunnableLambda(lambda query: rag.plan(query.question, query.visible, query.pending,
                [t.model_dump() for t in query.history],listings,query.limit)).invoke(q)
        except Exception:
            raise HTTPException(503, "Assistant unavailable")

    return chain.invoke(q)


def respond(state):
    q, sources = state["query"], state["sources"]
    if not sources:
        return {"answer": "No matching listing found in the current index.", "sources": []}
    answer = ""
    engine = "Local filters"
    if all(rag.keys()) and not os.getenv("INDEX_BUCKET"):
        try:
            answer = rag.answer(q.question, sources, [t.model_dump() for t in q.history])
            engine = "Voyage + FAISS + Gemini"
        except Exception:
            raise HTTPException(503, "Gemini unavailable.")
    elif os.getenv("INDEX_BUCKET"):
        engine = "Vertex"
        try:
            answer = Vertex().answer(q.question, sources)
        except Exception:
            raise HTTPException(503, "Answer generation unavailable.")
    refs = [int(n) for n in re.findall(r"\[(\d+)\]", answer)]
    if not refs or not all(1 <= n <= len(sources) for n in refs):
        if engine != "Local filters":
            engine = "Retrieved listings only"
        answer = "\n".join(f'{s["name"]} in {s["address"]} lists rent of ₹{s["priceRange"]:g} '
                           f'and {s["sharingType"]} sharing [{s["citation"]}].' for s in sources)
        if len(sources) > 1 and re.search(r"compare|cheaper|difference", q.question, re.I):
            rents = [s["priceRange"] for s in sources]
            answer += f"\nMonthly rent difference: ₹{max(rents)-min(rents):g}."
    return {"answer": answer, "sources": sources, "engine":engine}




from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough

chain = (RunnableParallel(query=RunnablePassthrough(), sources=RunnableLambda(retrieve))
         | RunnableLambda(respond)).with_config(run_name="Habinest listing assistant")








