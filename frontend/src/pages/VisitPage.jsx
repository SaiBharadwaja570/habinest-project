import { Link } from "react-router-dom";
import { useCatalog } from "../components/Catalog";
export default function Visits() {
  const { rows, status } = useCatalog("/api/visits/show");
  const homes = useCatalog("/api/pg/owner-pgs");
  return (
    <main className="wrap page">
      <h1>Visit requests</h1>
      {status ||
        homes.status ||
        (!rows.length ? (
          <p>No visit requests yet.</p>
        ) : (
          [...rows]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((v) => {
              const home = homes.rows.find((p) => p._id === v.pgId);
              return (
                <article key={v._id} className="record">
                  <time>
                    {new Date(v.date).toLocaleDateString("en-IN", {
                      dateStyle: "medium",
                    })}
                  </time>
                  <div>
                    <h3>{v.name}</h3>
                    {home && (
                      <Link to={"/" + home._id}>
                        {home.name} · {home.address}
                      </Link>
                    )}
                  </div>
                  <a href={"mailto:" + v.email}>{v.email}</a>
                  <a className="textlink" href={"tel:" + v.phone}>
                    {v.phone}
                  </a>
                </article>
              );
            })
        ))}
    </main>
  );
}
