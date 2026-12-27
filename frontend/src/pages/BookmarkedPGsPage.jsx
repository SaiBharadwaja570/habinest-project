import {useChatListings} from "../components/ChatWidget";
import { Link } from "react-router-dom";
import { Rooms, useCatalog } from "../components/Catalog";
import { useIdentity } from "../lib/auth";
export default function Bookmarks() {
  const user = useIdentity();
  return (
    <main className="wrap page">
      <h1>Saved PGs</h1>
      {user ? (
        <Saved />
      ) : (
        <>
          <p>Sign in to see your bookmarked rooms.</p>
          <Link className="btn" to="/login">
            Sign in
          </Link>{" "}
          <Link className="textlink" to="/register">
            Create account
          </Link>
        </>
      )}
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
