import {Bookmark} from "lucide-react"
import {useChatListings} from "../components/ChatWidget";
import { Link } from "react-router-dom";
import { Rooms, useCatalog } from "../components/Catalog";
import { useIdentity } from "../lib/auth";
export default function Bookmarks() {
  const user = useIdentity();
  return (
    <main className="wrap page">
      {user ? <><h1>Saved PGs</h1><Saved/></> : <section className="saved-empty">
        <Bookmark size={40} strokeWidth={1.5}/><h1>Saved PGs</h1>
        <p>Sign in to keep your favourite PGs in one place and compare them later.</p>
        <div><Link className="btn" to="/login">Sign in</Link><Link className="btn outlineBtn" to="/register">Create account</Link></div>
      </section>}
    </main>
  );
}
function Saved() {
  const { rows, status } = useCatalog("/api/bookmarks");
  useChatListings(rows)
  return (
    status ||
    (rows.length ? (
      <Rooms rows={rows} />
    ) : (
      <Link className="textlink" to="/filter">
        Find a PG to save
      </Link>
    ))
  );
}
