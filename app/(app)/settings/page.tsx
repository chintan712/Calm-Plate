import { requireUserId } from "@/lib/auth";
import { getLatestWeight, getProfile } from "@/lib/data";
import { todayIn } from "@/lib/dates";
import ProfileForm from "@/components/ProfileForm";
import SignOutButton from "@/components/SignOutButton";

export default async function SettingsPage() {
  const userId = await requireUserId();
  const profile = (await getProfile(userId))!;
  const latest = await getLatestWeight(userId, todayIn(profile.timezone));

  return (
    <main className="page stack">
      <div className="spread">
        <div>
          <h1>Goals & details</h1>
          <p className="muted" style={{ marginTop: 4 }}>Change anything and your targets update instantly.</p>
        </div>
        <SignOutButton />
      </div>
      <ProfileForm mode="settings" initial={{ ...profile, weightKg: latest?.weightKg ?? profile.startWeightKg }} />
    </main>
  );
}
