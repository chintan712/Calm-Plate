import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import ProfileForm from "@/components/ProfileForm";

export default async function Onboarding() {
  const userId = await requireUserId();
  if (await getProfile(userId)) redirect("/today");

  return (
    <main className="page stack">
      <div>
        <span className="pill">Step 1 of 1</span>
        <h1 style={{ marginTop: 10 }}>Let’s set a goal that feels right</h1>
        <p className="muted" style={{ marginTop: 6 }}>You can change any of this later in Settings.</p>
      </div>
      <ProfileForm mode="onboarding" initial={{}} />
    </main>
  );
}
