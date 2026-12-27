import { Brand } from "../components/Shell";
import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import axios from "axios";
import { auth, logout } from "../lib/auth";

export default function LoginPage({ register = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState(location.state?.owner ? "owner" : "user");
  const [previousPassword, setPreviousPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function resolveProfile(user) {
    if (!user) {
      setStep("credentials");
      return;
    }
    if (!user.emailVerified) {
      setStep("verify");
      return;
    }
    try {
      const { data } = await axios.get("/api/user");
      if (auth.currentUser?.uid === user.uid)
        navigate(data.data.type === "owner" ? "/pg-list" : "/", {
          replace: true,
        });
    } catch (err) {
      if (auth.currentUser?.uid !== user.uid) return;
      if (err.response?.data?.code === "onboarding") {
        setName(user.displayName || "");
        setStep("profile");
      } else {
        setStep("retry");
        setMessage("Could not load your Habinest profile. Please retry.");
      }
    }
  }

  useEffect(
    () =>
      onAuthStateChanged(auth, (user) => {
        void resolveProfile(user);
      }),
    [navigate],
  );
  async function run(action) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          {
            "auth/invalid-credential":
              "Check your email and password or reset your password.",
            "auth/popup-closed-by-user": "Google sign-in cancelled.",
            "auth/weak-password": "Use at least six characters.",
            "auth/email-already-in-use":
              "That email is registered. Try signing in.",
          }[err.code] ||
          "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    await run(async () => {
      if (step === "profile" || step === "link") {
        try {
          const result = await axios.post("/api/user/profile", {
            name,
            phone,
            type,
            previousPassword,
          });
          navigate(result.data.data.type === "owner" ? "/pg-list" : "/", {
            replace: true,
          });
        } catch (err) {
          if (err.response?.data?.code === "link") setStep("link");
          throw err;
        }
      } else if (register) {
        const result = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        await sendEmailVerification(result.user);
        setPassword("");
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setPassword("");
      }
    });
  }

  const titles = {
    loading: "Checking your session…",
    credentials: register ? "Create an account" : "Sign in",
    verify: "Verify your email",
    profile: "Complete your profile",
    link: "Link your existing profile",
    retry: "Profile unavailable",
  };
  const input = "w-full rounded-lg border border-stone-300 px-3 py-2 mt-1";
  const primary =
    "w-full rounded-lg bg-[#365c38] text-white py-2.5 disabled:opacity-60";
  return (
    <main className="access">
      <section className="fields space-y-5">
        <Brand />
        <h1 className="text-2xl font-bold">{titles[step]}</h1>
        {["credentials", "profile", "link"].includes(step) && (
          <form className="space-y-4" onSubmit={submit}>
            {step === "credentials" && (
              <label className="block">
                Email
                <input
                  className={input}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            {step === "credentials" && (
              <label className="block">
                Password
                <input
                  className={input}
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            {step === "profile" && (
              <>
                <label className="block">
                  Name
                  <input
                    className={input}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label className="block">
                  Phone
                  <input
                    className={input}
                    type="tel"
                    pattern="[0-9]{10,15}"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </label>
                <label className="block">
                  I want to
                  <select
                    className={input}
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                  >
                    <option value="user">Find a PG</option>
                    <option value="owner">List my PG</option>
                  </select>
                </label>
              </>
            )}
            {step === "link" && (
              <label>
                Previous Habinest password
                <input
                  className={input}
                  type="password"
                  required
                  value={previousPassword}
                  onChange={(e) => setPreviousPassword(e.target.value)}
                />
              </label>
            )}
            <button className={primary} disabled={busy}>
              {step === "credentials" ? titles.credentials : "Continue"}
            </button>
          </form>
        )}
        {step === "credentials" && (
          <> <div className="divider">or</div><button
            className="google w-full"
            disabled={busy}
            onClick={() =>
              run(() => signInWithPopup(auth, new GoogleAuthProvider()))
            }
          >
            <img src="/google.svg" width="20" alt=""/>Continue with Google
          </button></>
        )}

        {step === "credentials" && (
          <p className="text-sm">
            Have an older Habinest account? Use your original email to link your
            profile.
          </p>
        )}
        {step === "credentials" && (
          <div className="flex justify-between">
            {!register && (
              <Link to="/forgot-password" state={{ email }}>
                Forgot password?
              </Link>
            )}
            <Link to={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create account"}
            </Link>
          </div>
        )}

        {step === "verify" && (
          <>
            <p>
              Open the verification link sent to {auth.currentUser?.email}, then
              continue.
            </p>
            <button
              className={primary}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const user = auth.currentUser;
                  await user.reload();
                  await user.getIdToken(true);
                  await resolveProfile(user);
                  if (!user.emailVerified)
                    setMessage("Your email is still awaiting verification.");
                })
              }
            >
              I verified my email
            </button>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await sendEmailVerification(auth.currentUser);
                  setMessage("Verification email sent.");
                })
              }
            >
              Resend email
            </button>
          </>
        )}
        {step === "retry" && (
          <button
            disabled={busy}
            onClick={() => run(() => resolveProfile(auth.currentUser))}
          >
            Retry
          </button>
        )}
        {["verify", "profile", "link", "retry"].includes(step) && (
          <button className="block" onClick={() => run(logout)}>
            Sign out
          </button>
        )}
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
