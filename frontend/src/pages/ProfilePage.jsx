import {useNotice,Skeleton} from "../components/Feedback"
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
import { auth, logout } from "../lib/auth";
import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

const ProfilePage = () => {
  const {notify,feedback}=useNotice()
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [editField, setEditField] = useState(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [isOwner, setIsOwner] = useState(false);

  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
  });

  const handlePasswordChange = (e) => {
    setPasswordData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleChangePassword = async () => {
    const { currentPassword, newPassword } = passwordData;

    if (!currentPassword || !newPassword) {
      notify("Please fill in both fields.",true);
      return;
    }

    try {
      const identity = auth.currentUser;
      await reauthenticateWithCredential(
        identity,
        EmailAuthProvider.credential(identity.email, currentPassword),
      );
      await updatePassword(identity, newPassword);
      notify("Password changed successfully!");
      setPasswordData({ currentPassword: "", newPassword: "" });
      setEditField(null);
    } catch (err) {
      notify(err.response?.data?.message || "Failed to change password.",true);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/");
    } catch (error) {
      console.error(
        "Logout failed:",
        error.response?.data?.message || error.message,
      );
    }
  };

  const [loadError, setLoadError] = useState("");
  const fetchUser = async () => {
    try {
      const res = await axios.get(`${import.meta.env.VITE_BACKEND_USER}`, {
        withCredentials: true,
      });
      setUser(res.data.data);
      setIsOwner(res.data.data.type === "owner");
      setLoadError("");
      setFormData({
        name: res.data.data.name,
        email: res.data.data.email,
        phone: res.data.data.phone,
      });
    } catch (error) {
      setUser(null);
      if ([401, 403, 409].includes(error.response?.status))
        navigate("/login", { replace: true });
      else setLoadError("Could not load your profile.");
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleUpdate = async (field) => {
    try {
      if (field === "Email") {
        await verifyBeforeUpdateEmail(auth.currentUser, formData.email);
        notify("Check your new email to confirm the change.");
        setEditField(null);
        return;
      }
      const response = await axios.patch(
        `${import.meta.env.VITE_BACKEND_USER}/updateAccount${field}`,
        { [field.toLowerCase()]: formData[field.toLowerCase()] },
        { withCredentials: true },
      );
      setEditField(null);
      fetchUser();
      notify(`${field} updated successfully!`);
    } catch (err) {
      notify(err.message || "Update failed",true);
    }
  };
  return (
    <main className="wrap page account fields">
      {feedback}<h1>My profile</h1>
      {!user ? (
        loadError?<button onClick={fetchUser}>{loadError} Retry</button>:<Skeleton kind="fields"/>
      ) : (
        <>
          <p>{isOwner ? "Property owner" : "Renter"}</p>
          {["Name", "Email", "Phone", "Password"].map((field) => {
            const key = field.toLowerCase();
            return (
              <section key={field}>
                {editField === key ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (key === "password") handleChangePassword();
                      else handleUpdate(field);
                    }}
                  >
                    {key === "password" ? (
                      <>
                        {["currentPassword", "newPassword"].map((k) => (
                          <label key={k}>
                            {k === "currentPassword"
                              ? "Current password"
                              : "New password"}
                            <input
                              required
                              type="password"
                              name={k}
                              value={passwordData[k]}
                              onChange={handlePasswordChange}
                            />
                          </label>
                        ))}
                      </>
                    ) : (
                      <label>
                        {field}
                        <input
                          required
                          type={
                            key === "phone"
                              ? "tel"
                              : key === "email"
                                ? "email"
                                : "text"
                          }
                          name={key}
                          value={formData[key]}
                          onChange={handleChange}
                        />
                      </label>
                    )}
                    <button className="btn">Save</button>{" "}
                    <button type="button" onClick={() => setEditField(null)}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="line">
                    <div className="grow">
                      <strong>{field}</strong>
                      <p>{user[key]}</p>
                    </div>
                    <button
                      className="textlink"
                      onClick={() => {
                        setFormData({
                          name: user.name,
                          email: user.email,
                          phone: user.phone,
                        });
                        setEditField(key);
                      }}
                    >
                      Edit {key}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
          <Link
            className="textlink"
            to="/forgot-password"
            state={{ email: user.email }}
          >
            Forgot password?
          </Link>{" "}
          <button className="btn float-right" onClick={handleLogout}>
            Sign out
          </button>
        </>
      )}
    </main>
  );
};
export default ProfilePage;
