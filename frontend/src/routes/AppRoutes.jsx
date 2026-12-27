import {Skeleton} from "../components/Feedback";
import ChatWidget from "../components/ChatWidget";
import Shell from "../components/Shell";
import Recovery from "../pages/Recovery";
import React from "react";
import { useIdentity } from "../lib/auth";
import { Routes, Route, Navigate } from "react-router-dom";

import HomePage from "../pages/HomePage";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import OwnerPgForm from "../pages/OwnerPgForm";
import ProfilePage from "../pages/ProfilePage";
const PGListPage = React.lazy(() => import("../pages/PGListPage"));
const FilterListingPage = React.lazy(
  () => import("../pages/FilterListingPage"),
);
import BookmarkedPGsPage from "../pages/BookmarkedPGsPage";
const SinglePg = React.lazy(() => import("../pages/SinglePg"));
const Map = React.lazy(() => import("../components/Map"));
import UpdatePgPage from "../pages/UpdatePgPage";
import VisitPage from "../pages/VisitPage";

function App() {
  const identity = useIdentity();

  return (
    <ChatWidget key={identity?.uid || "guest"}><Shell>
      <React.Suspense fallback={<div className="wrap page"><Skeleton kind="rows"/></div>}>
        <Routes>
          <Route path="/" element={identity ? <Navigate to="/filter" replace /> : <HomePage />} />
          <Route path="/welcome" element={<LoginPage />} />
          <Route path="/:id" element={<SinglePg />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/owner-form" element={<OwnerPgForm />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/pg-list" element={<PGListPage />} />
          <Route path="/filter" element={<FilterListingPage />} />
          <Route path="/bookmarks" element={<BookmarkedPGsPage />} />
          <Route path="/map" element={<Map />} />
          <Route path="/update-pg/:id" element={<UpdatePgPage />} />
          <Route path="/visits" element={<VisitPage />} />
          <Route path="/forgot-password" element={<Recovery />} />
          <Route path="/reset-password" element={<Recovery key="reset" />} />
        </Routes>
      </React.Suspense>
    </Shell></ChatWidget>
  );
}

export default App;
