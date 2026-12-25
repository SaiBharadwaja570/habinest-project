"""Parse common housing filters before ranking public listings."""
import re
from catalog import tokens

def select(rows, question):
    text = question.casefold().replace(",", "")
    price = re.search(r"(under|below|less than|up to|upto|within|budget|max(?:imum)?|₹|rs\.?)\s*(?:of |is )?(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(k)?\b", text)
    if price:
        ceiling = float(price[2]) * (1000 if price[3] else 1)
        strict = price[1] in ("under","below","less than")
        rows = [r for r in rows if r["listing"]["priceRange"] < ceiling or
                (not strict and r["listing"]["priceRange"] == ceiling)]
    groups = {"gender": {"women":"women woman girls girl female ladies lady womens", "gents":"gents men man boys boy male mens", "coliving":"coliving mixed"},
              "sharingType":{"single":"single private solo", "double":"double twin", "triple":"triple"}}
    words = tokens(text)
    filtered = bool(price)
    for field, aliases in groups.items():
        wanted = {key for key, names in aliases.items() if words.intersection(names.split())}
        if wanted:
            filtered = True
            rows = [r for r in rows if r["listing"][field].casefold().split()[0] in wanted]
    place = re.search(r"\b(?:in|near|around|at)\s+([a-z]+(?:\s+[a-z]+)?)", text)
    if place and place[1].split()[0] not in ("my","the","a","under","budget"):
        city = re.split(r"\s+(?:under|below|for|with|within|up|less|max|and|near|around|please|pgs?|double|single|triple)\b",place[1])[0]
        rows = [r for r in rows if city in r["listing"]["address"].casefold()]
        filtered = True
    named = [r for r in rows if r["listing"]["name"].casefold() in text]
    if named:
        rows, filtered = named, True
    cheap = bool(words.intersection({"cheapest","affordable","lowest","cheaper"}))
    if cheap:
        local = [r for r in rows if tokens(r["listing"]["address"]) & words]
        rows = sorted(local or rows,key=lambda r:r["listing"]["priceRange"])
    return rows, filtered or cheap, cheap

