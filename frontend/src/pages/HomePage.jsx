import {useChatListings} from "../components/ChatWidget";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, MapPin, Search } from "lucide-react";
import { Rooms, useCatalog } from "../components/Catalog";
export default function HomePage() {
  const { rows, status } = useCatalog();
  useChatListings(rows.slice(0,3))
  const go = useNavigate();
  return (
    <main>
      <section className="hero">
        <div className="wrap">
          <img src="/room.webp" alt="" />
          <div className="intro">
            <h1>
              Find your place
              <br />
              in <em>Bengaluru.</em>
            </h1>
            <p>
              Compare PGs by neighbourhood, rent and room type. Save your
              favourites and book a visit.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go(
                  "/filter?q=" +
                    encodeURIComponent(
                      e.currentTarget.elements.area.value.trim(),
                    ),
                );
              }}
            >
              <MapPin size={22} />
              <input
                name="area"
                aria-label="Area or PG name"
                placeholder="Area or PG name"
              />
              <button className="btn accent">
                <Search size={18} />
                Search
              </button>
            </form>
            <div className="areas">
              {["Whitefield", "Brookefield", "Kundalahalli"].map((area) => (
                <Link key={area} to={"/filter?q=" + area}>
                  {area}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="wrap page">
        <div className="heading">
          <h2>Featured PGs</h2>
          <Link to="/filter" className="textlink">
            View all <ArrowRight size={18} />
          </Link>
        </div>
        {status || <Rooms rows={rows.slice(0, 3)} />}
      </section>
    </main>
  );
}
