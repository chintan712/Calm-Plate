"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const supabase = createClient();
  const redirectTo = () => `${window.location.origin}/auth/callback`;

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setState("sending");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo(), shouldCreateUser: true },
    });
    if (error) {
      setError(error.message);
      setState("idle");
    } else setState("sent");
  }

  async function google() {
    await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  }

  if (state === "sent") {
    return (
      <div className="stack" style={{ gap: 10 }}>
        <span className="pill">Check your inbox</span>
        <p>
          We sent a sign-in link to <strong>{email}</strong>. Open it on this device to continue.
        </p>
        <button className="ghost" onClick={() => setState("idle")}>Use a different email</button>
      </div>
    );
  }

  return (
    <form onSubmit={sendLink} className="stack" style={{ gap: 12 }}>
      <label className="field">
        Email
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      <button className="primary" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Email me a sign-in link"}
      </button>
      {googleEnabled && (
        <button type="button" onClick={google}>
          Continue with Google
        </button>
      )}
      {error && <p className="error small">{error}</p>}
    </form>
  );
}
