"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearDraft, flushDraft, loadDraft, saveDraft } from "@/lib/drafts";

export default function WeightCard({ day, current }: { day: string; current: number | null }) {
  const router = useRouter();
  const [value, setValue] = useState(current ? String(current) : "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // Keep a typed but unsaved weight through tab switches.
  const draftKey = `weight.${day}`;
  useEffect(() => {
    const d = loadDraft<string>(draftKey);
    if (d) setValue(d);
    return () => flushDraft(draftKey);
  }, [draftKey]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(value);
    if (!(w >= 25 && w <= 300)) return setState("error");
    setState("saving");
    const res = await fetch("/api/weight", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ day, weightKg: w }),
    });
    setState(res.ok ? "saved" : "error");
    if (res.ok) {
      clearDraft(draftKey);
      router.refresh();
    }
  }

  return (
    <form onSubmit={save} className="row" style={{ gap: 8 }}>
      <label className="small" htmlFor="w" style={{ fontWeight: 700 }}>Weigh-in</label>
      <input id="w" type="number" inputMode="decimal" step="0.1" min={25} max={300} placeholder="kg" value={value} onChange={(e) => { setValue(e.target.value); setState("idle"); saveDraft(draftKey, e.target.value); }} style={{ width: 110, flex: "0 0 auto" }} />
      <button className="ghost" disabled={state === "saving"}>{state === "saved" ? "Saved ✓" : state === "saving" ? "Saving…" : "Save"}</button>
      {state === "error" && <span className="error small">Enter a weight between 25 and 300 kg.</span>}
    </form>
  );
}
