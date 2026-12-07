"use client";
// Sign-in is Google only: no passwords, no emails to send, no SMTP.
// Clicking the button sends the browser to Google, then back to /auth/callback.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Supabase can report problems in the URL hash (#error_description=...).
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const msg = hash.get("error_description");
    if (msg) {
      setError(msg.replace(/\+/g, " "));
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  async function google() {
    setBusy(true);
    setError("");
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" }, // let people pick which Google account
      },
    });
    // On success the browser has already left for Google, so we only get here on an error.
    if (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <button className="primary" onClick={google} disabled={busy} style={{ minHeight: 52 }}>
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      <p className="tiny" style={{ textAlign: "center" }}>
        We only use your name and email from Google to create your account.
      </p>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
