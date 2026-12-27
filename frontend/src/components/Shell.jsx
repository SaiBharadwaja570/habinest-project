import { useState, useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import axios from "axios";
import { auth, logout, useIdentity } from "../lib/auth";

export function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/nest.svg" width="35" alt="" />
      habinest
    </Link>
  );
}

export default function Shell({ children }) {
  const user = useIdentity();
  const [owner, setOwner] = useState(null);
  const [ready, mark] = useState(false);
  const { pathname } = useLocation();
  const restricted =
    ["/pg-list", "/owner-form", "/visits"].includes(pathname) ||
    pathname.startsWith("/update-pg/");
  const [open, setOpen] = useState(false);

  const go = useNavigate();
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    const control = new AbortController();
    auth.authStateReady().then(() => mark(true));
    if (user)
      axios
        .get("/api/user", { signal: control.signal })
        .then((r) => setOwner(r.data.data.type === "owner"))
        .catch(() => {
          if (!control.signal.aborted) setOwner(false);
        });
    return () => control.abort();
  }, [user, pathname]);
  useEffect(() => {
    if (owner && pathname === "/filter") go("/pg-list", { replace: true });
  }, [owner, pathname, go]);
  if (
    [
      "/login",
      "/welcome",
      "/register",
      "/forgot-password",
      "/reset-password",
    ].includes(pathname)
  )
    return children;
  return (
    <div className="site">
      <header className="mast">
        <div className="wrap line">
          <Brand />
          <nav
            className={open ? "expanded" : ""}
            onClick={() => setOpen(false)}
          >
            {owner ? (
              <>
                <NavLink to="/pg-list">My listings</NavLink>
                <NavLink to="/visits">Visits</NavLink>
              </>
            ) : (
              <>
                <NavLink to="/filter">Find PGs</NavLink>
                <NavLink to="/bookmarks">Saved</NavLink>
              </>
            )}
            {!user && (
              <NavLink to="/register" state={{ owner: true }}>
                List your PG
              </NavLink>
            )}
            {user && (
              <button
                onClick={async () => {
                  await logout();
                  go("/");
                }}
              >
                Sign out
              </button>
            )}
          </nav>
          <Link className="btn" to={user ? "/profile" : "/login"}>
            {user ? "Profile" : "Sign in"}
          </Link>
          <button
            className="toggle"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {!restricted || owner ? (
        children
      ) : (
        <main className="wrap page">
          <h1>Owner access</h1>
          {!ready || (user && owner === null) ? (
            <p>Checking your account…</p>
          ) : user ? (
            <p>
              We couldn’t verify an owner account. Check your profile or try
              again.
            </p>
          ) : (
            <Link className="btn" to="/login">
              Sign in as an owner
            </Link>
          )}
        </main>
      )}
      <footer className="wrap line">
        <Brand />
        {!owner && <Link to="/filter">Find PGs</Link>}
        <Link
          to={owner ? "/pg-list" : user ? "/profile" : "/register"}
          state={{ owner: true }}
        >
          {owner ? "My listings" : user ? "Profile" : "List your PG"}
        </Link>
      </footer>
    </div>
  );
}
