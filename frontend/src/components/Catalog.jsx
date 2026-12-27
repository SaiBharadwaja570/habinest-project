import {Skeleton} from "./Feedback";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowUpRight, MapPin } from "lucide-react";

export function useCatalog(url = "/api/pg") {
  const [rows, set] = useState(null);
  const [error, fail] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fail("");
    axios
      .get(url, { signal: controller.signal })
      .then(({ data }) => set(data.bookmarks ?? data.data ?? []))
      .catch((e) => {
        if (!controller.signal.aborted)
          fail(e.response?.data?.message || "Couldn’t load this page.");
      });
    return () => controller.abort();
  }, [url, revision]);
  return {
    rows: rows || [],
    refresh: () => reload((n) => n + 1),
    status: error ? (
      <p role="alert">
        {error}{" "}
        <button className="textlink" onClick={() => reload((n) => n + 1)}>
          Retry
        </button>
      </p>
    ) : !rows ? (
      <Skeleton kind={url.endsWith("owner-pgs")||url.endsWith("show")?"rows":"rooms"}/>
    ) : null,
  };
}

export function Rooms({ rows }) {
  return (
    <div className="rooms">
      {rows.map((p) => (
        <Link className="room" key={p._id} to={"/" + p._id}>
          <div className="photo">
            <img loading="lazy" alt={p.name} src={p.photo} />
            <span>
              {p.gender} · {p.sharingType} sharing
            </span>
          </div>
          <div className="line">
            <h3>{p.name}</h3>
            <ArrowUpRight size={20} />
          </div>
          <p>
            <MapPin size={16} />
            {p.address}
          </p>
          <strong>₹{Number(p.priceRange).toLocaleString("en-IN")}</strong> /
          month onwards
        </Link>
      ))}
    </div>
  );
}
