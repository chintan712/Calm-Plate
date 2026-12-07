import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth";
import LoginForm from "./LoginForm";

const ERRORS: Record<string, string> = {
  access_denied: "Google sign-in was cancelled. Try again whenever you’re ready.",
  other_browser: "Google sign-in didn’t finish. Please try again in the same browser.",
  missing: "Google sign-in didn’t finish. Please try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUserId()) redirect("/today");
  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? "Sign-in didn’t work that time. Please try again.") : "";

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <div className="card" style={{ width: "min(100%, 420px)", display: "grid", gap: 18 }}>
        <div>
          <h1 style={{ fontSize: 30 }}>Welcome to Calm Plate</h1>
          <p className="muted" style={{ marginTop: 6 }}>Sign in or create an account with Google. It’s the same step.</p>
        </div>
        {message && <p className="error small">{message}</p>}
        <LoginForm />
      </div>
    </main>
  );
}
