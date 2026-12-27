import {useChatListings} from "../components/ChatWidget";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Rooms, useCatalog } from "../components/Catalog";

export default function Find() {
  const [params, change] = useSearchParams();
  const { rows, status, refresh } = useCatalog();
  const [page, set] = useState(1);
  const field = (name) => ({
    value: params.get(name) || "",
    onChange: (e) => {
      const value = e.target.value;
      if (value) params.set(name, value);
      else params.delete(name);
      change(params, { replace: true });
      set(1);
    },
  });
  const matches = rows.filter(
    (p) =>
      (p.name + " " + p.address)
        .toLowerCase()
        .includes(field("q").value.trim().toLowerCase()) &&
      (!field("gender").value || p.gender === field("gender").value) &&
      (!field("sharing").value ||
        (p.sharingType || "")
          .toLowerCase()
          .split(",")
          .map((s) => s.trim())
          .includes(field("sharing").value.toLowerCase())) &&
      p.priceRange >= Number(field("min").value) &&
      p.priceRange <= Number(field("max").value || Infinity),
  );
  const clear = () => {
    change({});
    set(1);
  };
  const current = Math.min(page, Math.ceil(matches.length / 9) || 1);
  useChatListings(matches.slice((current-1)*9,current*9),refresh)
  return (
    <main className="wrap page">
      <h1>Find a PG</h1>
      <div className="filters fields">
        <label>
          Location or name
          <input type="search" placeholder="Search all PGs" {...field("q")} />
        </label>
        <label>
          For
          <select {...field("gender")}>
            <option value="">Everyone</option>
            <option>Women</option>
            <option>Gents</option>
            <option>Coliving</option>
          </select>
        </label>
        <label>
          Sharing
          <select {...field("sharing")}>
            <option value="">Any room</option>
            <option>Single</option>
            <option>Double</option>
            <option>Triple</option>
          </select>
        </label>
        <label>
          Min rent (₹)
          <input min="0" type="number" placeholder="0" {...field("min")} />
        </label>
        <label>
          Max rent (₹)
          <input min="0" type="number" placeholder="Any" {...field("max")} />
        </label>
        <button className="textlink" onClick={clear}>
          Clear filters
        </button>
      </div>
      <section id="results">
        {status || (
          <>
            <p className="count">
              {matches.length
                ? matches.length + " PGs found"
                : "No matches. Try a nearby area or a wider rent range."}
            </p>
            <Rooms rows={matches.slice(9 * (current - 1), 9 * current)} />
            {matches.length > 9 && (
              <nav className="pager" aria-label="Listing pages">
                {Array.from(
                  { length: Math.ceil(matches.length / 9) },
                  (_, i) => (
                    <button
                      key={i}
                      aria-current={current === i + 1 ? "page" : undefined}
                      onClick={() => {
                        set(i + 1);
                        document.getElementById("results").scrollIntoView();
                      }}
                    >
                      {i + 1}
                    </button>
                  ),
                )}
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}
