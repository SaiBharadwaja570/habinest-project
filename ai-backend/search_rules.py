"""Exact housing constraints applied before semantic ranking."""


def normalize_place(value):
    return "".join(value.casefold().split()).replace("bangalore", "bengaluru")


def matching_listings(listings, *, category, area, sharing, max_rent):
    """Return only listings that satisfy every stated requirement."""
    place = normalize_place(area)
    return [home for home in listings
            if (category in ("Any", "Missing") or home["gender"] == category)
            and (sharing in ("Any", "Missing")
                 or sharing.casefold() in [s.strip().casefold() for s in home["sharingType"].split(",")])
            and (not max_rent or home["priceRange"] <= max_rent)
            and (place in ("", "any", "anywhere", "missing")
                 or place in normalize_place(home["address"]))]


def other_area_listings(listings, *, category, sharing, max_rent):
    """Relax only the area; the caller must label these as alternatives."""
    return matching_listings(listings, category=category, area="Any",
                             sharing=sharing, max_rent=max_rent)
