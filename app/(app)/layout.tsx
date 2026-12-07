// Every page inside (app)/ needs a signed-in user WITH a profile.
// The (app) folder name is a "route group": it shares this layout without adding to the URL.
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { getProfile } from "@/lib/data";
import Nav from "@/components/Nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUserId();
  if (!(await getProfile(userId))) redirect("/onboarding");

  return (
    <>
      <Nav />
      {children}
    </>
  );
}
