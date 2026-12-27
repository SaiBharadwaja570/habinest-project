import React from "react";
import { useIdentity } from "../lib/auth";
import { Routes, Route } from "react-router-dom";

import HomePage from "../pages/HomePage";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import OwnerPgForm from "../pages/OwnerPgForm";
import ProfilePage from "../pages/ProfilePage";
import PGListPage from "../pages/PGListPage";
import FilterListingPage from "../pages/FilterListingPage";
import BookmarkedPGsPage from "../pages/BookmarkedPGsPage";
import SinglePg from "../pages/SinglePg";
import Map from "../components/Map";
import UpdatePgPage from "../pages/UpdatePgPage";
import VisitPage from "../pages/VisitPage";


function App() {
  const identity = useIdentity();


  return (
    <Routes key={identity?.uid || "guest"}>
      <Route path="/" element={<HomePage />} />
      <Route path="/welcome" element={<LoginPage />} />
      <Route path="/:id" element={<SinglePg />} />
      <Route
        path="/login"
        element={
          <LoginPage />
        }
      />
      <Route
        path="/register"
        element={
          <RegisterPage />
        }
      />
      <Route path="/owner-form" element={<OwnerPgForm />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/pg-list" element={<PGListPage />} />
      <Route path="/filter" element={<FilterListingPage />} />
      <Route path="/bookmarks" element={<BookmarkedPGsPage />} />
      <Route path="/map" element={<Map />} />
      <Route path="/update-pg/:id" element={<UpdatePgPage />} />
      <Route path="/visits" element={<VisitPage />} />
    </Routes>
  );
}

export default App;
