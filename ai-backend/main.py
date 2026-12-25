import os
import re
from threading import Lock
from time import monotonic
from typing import Annotated

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from catalog import rank, read_index
from cloud import Vertex

app = FastAPI(title="Habinest listing assistant")
_lock = Lock()
_index = None
_loaded = 0.0


def index():
    global _index, _loaded
    with _lock:
        if _index is None or monotonic() - _loaded > 120:
            try:
                _index = read_index()
                _loaded = monotonic()
            except Exception:
                raise HTTPException(503, "Listing index unavailable. Run the catalog sync.")
        return _index


class Query(BaseModel):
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
    return {"mode": catalog["mode"], "listings": len(catalog["rows"])}


def retrieve(q):
    catalog = index()
    rows = [row for row in catalog["rows"]
            if (q.listing_ids is None or row["listing"]["_id"] in q.listing_ids)
            and (q.max_rent is None or row["listing"]["priceRange"] <= q.max_rent)
            and (not q.location or q.location.casefold() in row["listing"]["address"].casefold())
            and (not q.sharing_type or q.sharing_type.casefold() == row["listing"]["sharingType"].casefold())]
    vector = None
    if rows and catalog["mode"] == "vertex":
        try:
            vector = Vertex().embed(q.question, "RETRIEVAL_QUERY")
        except Exception:
            raise HTTPException(503, "Embedding service unavailable.")
    matches = rank(rows, q.question, vector)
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
    sources = retrieve(q)
    if not sources:
        return {"answer": "No matching listing found in the current index.", "sources": []}
    answer = ""
    if os.getenv("INDEX_BUCKET"):
        try:
            answer = Vertex().answer(q.question, sources)
        except Exception:
            raise HTTPException(503, "Answer generation unavailable.")
    refs = [int(n) for n in re.findall(r"\[(\d+)\]", answer)]
    if not refs or not all(1 <= n <= len(sources) for n in refs):
        answer = "\n".join(f'{s["name"]} in {s["address"]} lists rent of ₹{s["priceRange"]:g} '
                           f'and {s["sharingType"]} sharing [{s["citation"]}].' for s in sources)
    return {"answer": answer, "sources": sources}

