import { redirect } from "next/navigation";
import { currentUserId } from "@/lib/auth";
import LoginForm from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUserId()) redirect("/today");
  const { error } = await searchParams;

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <div className="card" style={{ width: "min(100%, 420px)", display: "grid", gap: 18 }}>
        <div>
          <h1 style={{ fontSize: 30 }}>Welcome to Calm Plate</h1>
          <p className="muted" style={{ marginTop: 6 }}>Sign in or create an account — it’s the same step.</p>
        </div>
        {error === "link" && <p className="error small">That sign-in link expired or was already used. Request a new one.</p>}
        <LoginForm googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH === "1"} />
      </div>
    </main>
  );
}
