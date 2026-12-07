"use client";
import { clearAllDrafts } from "@/lib/drafts";

/** Signs out and clears any unsaved drafts from this browser first. */
export default function SignOutButton() {
  return (
    <form action="/auth/signout" method="post" onSubmit={() => clearAllDrafts()}>
      <button className="ghost">Sign out</button>
    </form>
  );
}
