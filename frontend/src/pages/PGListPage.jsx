import {useChatListings} from "../components/ChatWidget";
import axios from "axios";
import { Link } from "react-router-dom";
import { useState, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useCatalog } from "../components/Catalog";
export default function Listings() {
  const { rows, status, refresh } = useCatalog("/api/pg/owner-pgs");
  useChatListings(rows,refresh,true)
  const [error, fail] = useState("");
  const dialog=useRef(null)
  const [target,choose]=useState(null)
  const [deleting,setDeleting]=useState(false)
  async function remove() {
    const p=target
    setDeleting(true)
    try {
      await axios.delete("/api/pg/" + p._id);
      fail("");
      dialog.current.close();
      refresh();
    } catch {
      fail("Couldn’t delete this listing. Try again.");
    } finally {setDeleting(false)}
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
      <dialog ref={dialog} className="delete-dialog" aria-labelledby="delete-title" onCancel={e=>{if(deleting)e.preventDefault()}}>
        <h2 id="delete-title">Delete listing?</h2>
        <p>{target?.name} will be removed permanently. This cannot be undone.</p>
        {error && <p role="alert">{error}</p>}
        <div className="line">
          <button autoFocus className="btn outlineBtn" disabled={deleting} onClick={()=>dialog.current.close()}>Cancel</button>
          <button className="btn accent" disabled={deleting} onClick={remove}>{deleting?"Deleting…":"Delete listing"}</button>
        </div>
      </dialog>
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
                  onClick={() => {choose(p);fail("");dialog.current.showModal()}}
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
