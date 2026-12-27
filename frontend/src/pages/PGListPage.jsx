import {useChatListings} from "../components/ChatWidget";
import axios from "axios";
import { Link } from "react-router-dom";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useCatalog } from "../components/Catalog";
export default function Listings() {
  const { rows, status, refresh } = useCatalog("/api/pg/owner-pgs");
  useChatListings(rows,refresh,true)
  const [error, fail] = useState("");
  async function remove(p) {
    if (!confirm("Delete " + p.name + "? This can’t be undone.")) return;
    try {
      await axios.delete("/api/pg/" + p._id);
      fail("");
      refresh();
    } catch {
      fail("Couldn’t delete this listing. Try again.");
    }
  }
  return (
    <main className="wrap page">
      <div className="heading">
        <h1>My listings</h1>
        <Link className="btn accent" to="/owner-form">
          <Plus size={18} />
          Add PG
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {status ||
        (!rows.length ? (
          <p>Add your first PG to start taking visit requests.</p>
        ) : (
          rows.map((p) => (
            <article className="record" key={p._id}>
              <img src={p.photo} alt="" />
              <Link to={"/" + p._id}>
                <h3>{p.name}</h3>
                <p>{p.address}</p>
              </Link>
              <div>
                <strong>
                  ₹{Number(p.priceRange).toLocaleString("en-IN")} / month
                </strong>
                <p>
                  {p.gender} · {p.sharingType}
                </p>
              </div>
              <div className="line">
                <Link className="btn outlineBtn" to={"/update-pg/" + p._id}>
                  Edit
                </Link>
                <button
                  className="textlink"
                  aria-label={"Delete " + p.name}
                  onClick={() => remove(p)}
                >
                  <Trash2 size={19} />
                </button>
              </div>
            </article>
          ))
        ))}
    </main>
  );
}
