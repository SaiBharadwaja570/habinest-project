import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
} from "firebase/auth";
import { auth } from "../lib/auth";
import { Brand } from "../components/Shell";

export default function Recovery() {
  const { state, search, pathname } = useLocation();
  const code = new URLSearchParams(search).get("oobCode");
  const [email, setEmail] = useState(state?.email || "");
  const [step, set] = useState("request");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (pathname !== "/reset-password") return;
    if (!code) {
      set("expired");
      return;
    }
    let active = true;
    set("checking");
    verifyPasswordResetCode(auth, code)
      .then((address) => {
        if (active) {
          setEmail(address);
          set("change");
        }
      })
      .catch(() => {
        if (active) set("expired");
      });
    return () => {
      active = false;
    };
  }, [code, pathname]);
  async function submit(e) {
    e.preventDefault();
    fail("");
    wait(true);
    try {
      if (step === "change") {
        const { password, repeat } = e.currentTarget.elements;
        if (password.value !== repeat.value)
          return fail("Passwords don’t match. Enter them again.");
        await confirmPasswordReset(auth, code, password.value);
        set("done");
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        set("sent");
      }
    } catch (e) {
      if (e.code === "auth/user-not-found") set("sent");
      else if (
        ["auth/expired-action-code", "auth/invalid-action-code"].includes(
          e.code,
        )
      )
        set("expired");
      else
        fail(
          e.code === "auth/weak-password"
            ? "Choose a stronger password."
            : "Couldn’t complete this request. Please try again later.",
        );
    } finally {
      wait(false);
    }
  }
  return (
    <main className="access">
      <section className="fields space-y-5">
        <Brand />
        <h1>
          {
            {
              request: "Forgot password?",
              sent: "Check your inbox",
              checking: "Checking link…",
              expired: "Link unavailable",
              change: "Set a new password",
              done: "Password updated",
            }[step]
          }
        </h1>
        {step === "request" && (
          <p>Enter your account email to get a password reset link.</p>
        )}
        {step === "sent" && (
          <p role="status">
            If {email} is registered, a reset link is on its way. Check your
            spam folder too.
          </p>
        )}
        {step === "expired" && (
          <>
            <p>This link may have expired or already been used.</p>
            <Link to="/forgot-password">Request a new link</Link>
          </>
        )}
        {step === "done" && <p>Sign in with your new password.</p>}
        {["request", "change", "sent"].includes(step) && (
          <form onSubmit={submit}>
            {step === "change" ? (
              <>
                <p>{email}</p>
                <label>
                  New password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    name="password"
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    name="repeat"
                  />
                </label>
              </>
            ) : (
              step === "request" && (
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              )
            )}
            <button disabled={busy} className="btn w-full">
              {busy
                ? "Please wait…"
                : step === "change"
                  ? "Update password"
                  : step === "sent"
                    ? "Resend link"
                    : "Send reset link"}
            </button>
          </form>
        )}
        {step === "sent" && (
          <button
            onClick={() => {
              fail("");
              set("request");
            }}
          >
            Use another email
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        <Link className="block" to="/login">
          Back to sign in
        </Link>
      </section>
    </main>
  );
}
