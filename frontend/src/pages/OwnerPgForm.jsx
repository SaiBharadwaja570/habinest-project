import {Skeleton} from "../components/Feedback";
import { useState, useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import axios from "axios";

export default function ListingEditor() {
  const { id } = useParams();
  const go = useNavigate();
  const [home, set] = useState(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [photo, preview] = useState("");
  const [sharingTypes, setSharingTypes] = useState(["Single"]);
  useEffect(() => {
    const c = new AbortController();
    if (id)
      axios
        .get("/api/pg/" + id, { signal: c.signal })
        .then((r) => {
          const d = r.data.data;
          set(d);
          const parsed = (d.sharingType || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          setSharingTypes(parsed.length ? parsed : ["Single"]);
        })
        .catch(() => {
          if (!c.signal.aborted) fail("Unable to load this property.");
        });
    else set({});
    return () => c.abort();
  }, [id]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  async function submit(e) {
    e.preventDefault();
    if (!sharingTypes.length) {
      fail("Select at least one room sharing type.");
      return;
    }
    const data = new FormData(e.currentTarget);
    data.set("sharingType", sharingTypes.join(", "));
    if (!data.get("photo").size) data.delete("photo");
    fail("");
    wait(true);
    try {
      if (id) await axios.put("/api/pg/" + id, data);
      else await axios.post("/api/pg", data);
      go("/pg-list");
    } catch (e) {
      fail(
        e.response?.data?.message || "Couldn’t save your listing. Try again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <main className="wrap page">
      <Link className="textlink mb-6" to="/pg-list">
        Back to my listings
      </Link>
      <h1>{id ? "Edit listing" : "List a PG"}</h1>
      {!home&&!error&&<Skeleton kind="detail"/>}
      {home && (
        <form className="editor fields" onSubmit={submit}>
          <div>
            <label>
              Property name
              <input name="name" defaultValue={home.name} required />
            </label>
            <label>
              Full address
              <input name="address" defaultValue={home.address} required />
            </label>
            <label>
              Monthly rent (₹)
              <input
                name="priceRange"
                type="number"
                min="1"
                defaultValue={home.priceRange}
                required
              />
            </label>
            <div className="line">
              <fieldset>
                <legend>Room types</legend>
                <div className="flex flex-wrap gap-3 mt-1">
                  {["Single", "Double", "Triple"].map((opt) => (
                    <label key={opt} className="inline-flex items-center gap-1.5 font-normal">
                      <input
                        type="checkbox"
                        checked={sharingTypes.includes(opt)}
                        onChange={(e) =>
                          setSharingTypes((prev) =>
                            e.target.checked
                              ? [...prev, opt]
                              : prev.filter((item) => item !== opt),
                          )
                        }
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                For
                <select name="gender" defaultValue={home.gender}>
                  <option>Women</option>
                  <option>Gents</option>
                  <option>Coliving</option>
                </select>
              </label>
            </div>
          </div>
          <label>
            Property photo
            {photo || home.photo ? (
              <img
                className="preview"
                alt="Listing preview"
                src={photo || home.photo}
              />
            ) : (
              <span className="preview">Choose a clear photo of the room</span>
            )}
            <input
              type="file"
              name="photo"
              required={!id}
              accept="image/*"
              onChange={(e) =>
                preview(
                  e.target.files[0]
                    ? URL.createObjectURL(e.target.files[0])
                    : "",
                )
              }
            />
          </label>
          <button className="btn accent" disabled={busy}>
            {busy ? "Saving…" : id ? "Save changes" : "Publish listing"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
