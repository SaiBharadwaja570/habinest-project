import json
import math
import os
import re
from collections import Counter
from pathlib import Path

import httpx
from google.cloud import storage
from pydantic import BaseModel, Field

from cloud import Vertex


class Listing(BaseModel):
    id: str = Field(alias="_id", pattern=r"^[0-9a-fA-F]{24}$")
    name: str = Field(min_length=1, max_length=500)
    address: str = Field(max_length=1500)
    priceRange: float = Field(ge=0, allow_inf_nan=False)
    sharingType: str
    gender: str


def read_index():
    bucket = os.getenv("INDEX_BUCKET")
    if bucket:
        blob = storage.Client().bucket(bucket).blob("listings.json")
        return json.loads(blob.download_as_bytes())
    return json.loads(Path(os.getenv("INDEX_PATH", "index.json")).read_text(encoding="utf-8"))


def public_listings(payload):
    if payload.get("success") is not True or not isinstance(payload.get("data"), list):
        raise ValueError("Expected Habinest listing collection")
    return [Listing.model_validate(raw).model_dump(by_alias=True) for raw in payload["data"]]


def sync():
    bucket = os.getenv("INDEX_BUCKET")
    url = os.getenv("LISTINGS_URL")
    if url:
        response = httpx.get(url, timeout=90)
        response.raise_for_status()
        items = public_listings(response.json())
    else:
        source = storage.Client().bucket(bucket).blob("source.json")
        items = public_listings(json.loads(source.download_as_bytes()))
    mode = "vertex" if bucket else "local"
    old = {}
    generation = 0
    if bucket:
        blob = storage.Client().bucket(bucket).get_blob("listings.json")
        if blob:
            generation = blob.generation
            previous = json.loads(blob.download_as_bytes(if_generation_match=generation))
            old = {row["listing"]["_id"]: row for row in previous["rows"]}
        else:
            blob = storage.Client().bucket(bucket).blob("listings.json")
        vertex = Vertex()
    rows = []
    for item in items:
        row = {"listing": item}
        if bucket:
            cached = old.get(item["_id"], {})
            row["vector"] = (cached["vector"] if cached.get("listing") == item else
                             vertex.embed(json.dumps(item, ensure_ascii=False), "RETRIEVAL_DOCUMENT"))
        rows.append(row)
    body = json.dumps({"mode": mode, "rows": rows}, ensure_ascii=False)
    if bucket:
        blob.upload_from_string(body, content_type="application/json", if_generation_match=generation)
    else:
        from tempfile import NamedTemporaryFile
        target = Path(os.getenv("INDEX_PATH", "index.json"))
        with NamedTemporaryFile(dir=target.parent, mode="w", encoding="utf-8", delete=False) as output:
            output.write(body)
        os.replace(output.name, target)
    print(f"Indexed {len(rows)} listings in {mode} mode.")


def tokens(text):
    stop = {"i", "me", "a", "an", "the", "in", "for", "near", "with", "find", "show", "pg", "pgs"}
    return set(re.findall(r"\w+", text.casefold())) - stop


def rank(rows, question, vector=None):
    if vector is None:
        docs = [tokens(" ".join(str(val) for key, val in row["listing"].items()
                                if key != "_id")) for row in rows]
        freq = Counter(term for doc in docs for term in doc)
        query = tokens(question)
        scores = [sum(math.log1p(len(rows) / freq[t]) for t in doc & query) for doc in docs]
    else:
        def cosine(other):
            return sum(a*b for a, b in zip(vector, other, strict=True)) / (
                math.sqrt(sum(x*x for x in vector) * sum(x*x for x in other)) or 1)
        scores = [cosine(row["vector"]) for row in rows]
    return [row["listing"] for score, row in sorted(zip(scores, rows), key=lambda p: -p[0])
            if score > 0]


if __name__ == "__main__":
    sync()

