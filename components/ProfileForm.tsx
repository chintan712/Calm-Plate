"use client";
// Used for onboarding and settings. Shows the calorie goal live as you change things,
// using the same pure functions the server uses (lib/nutrition.ts), so no request is needed.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ACTIVITY, healthyRange, targetsFor, weeksToGoal, type Profile } from "@/lib/nutrition";
import { clearDraft, flushDraft, loadDraft, saveDraft } from "@/lib/drafts";

type Initial = Partial<Profile> & { weightKg?: number };

const GOALS = [
  { v: "gain", l: "Gain weight" },
  { v: "lose", l: "Lose weight" },
  { v: "maintain", l: "Maintain" },
] as const;
const PACES = [
  { v: "gentle", l: "Gentle" },
  { v: "steady", l: "Steady" },
  { v: "faster", l: "Faster" },
] as const;
const DIETS = [
  { v: "veg", l: "Vegetarian" },
  { v: "nonveg", l: "Non-veg" },
  { v: "vegan", l: "Vegan" },
] as const;

export default function ProfileForm({ initial, mode }: { initial: Initial; mode: "onboarding" | "settings" }) {
  const router = useRouter();
  const [f, setF] = useState({
    name: initial.name ?? "",
    sex: initial.sex ?? "female",
    age: initial.age ?? 25,
    heightCm: initial.heightCm ?? 160,
    weightKg: initial.weightKg ?? 55,
    activity: initial.activity ?? 1.375,
    goal: initial.goal ?? "gain",
    targetWeightKg: initial.targetWeightKg ?? null,
    pace: initial.pace ?? "steady",
    diet: initial.diet ?? "veg",
  });
  const [imperial, setImperial] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Keep unsaved changes through tab switches and reloads until "Save" is pressed.
  const draftKey = `profile.${mode}`;
  const [loaded, setLoaded] = useState(false);
  const [restored, setRestored] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const d = loadDraft<{ f: typeof f; imperial: boolean }>(draftKey);
    if (d?.f) {
      setF((s) => ({ ...s, ...d.f }));
      setImperial(Boolean(d.imperial));
      setRestored(true);
      setDirty(true);
    }
    setLoaded(true);
    return () => flushDraft(draftKey);
  }, [draftKey]);
  useEffect(() => {
    if (loaded && dirty) saveDraft(draftKey, { f, imperial });
  }, [loaded, dirty, draftKey, f, imperial]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setDirty(true);
    setF((s) => ({ ...s, [k]: v }));
  };

  const preview = useMemo(() => {
    const p: Profile = { ...f, name: f.name || null, startWeightKg: f.weightKg, timezone: "UTC" };
    const valid = f.age >= 13 && f.heightCm >= 120 && f.weightKg >= 25;
    if (!valid) return null;
    const t = targetsFor(p, f.weightKg);
    return { t, weeks: weeksToGoal(p, f.weightKg, t), range: healthyRange(f.heightCm) };
  }, [f]);

  const ft = Math.floor(f.heightCm / 30.48);
  const inch = Math.round((f.heightCm - ft * 30.48) / 2.54);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...f,
        name: f.name.trim() || null,
        targetWeightKg: f.goal === "maintain" ? null : f.targetWeightKg,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error ?? "Couldn’t save. Please try again.");
      return;
    }
    clearDraft(draftKey);
    router.push(mode === "onboarding" ? "/today" : "/today?saved=1");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="grid2">
      <div className="card stack">
        <label className="field">
          What should we call you? <span className="tiny">Optional</span>
          <input value={f.name} maxLength={40} onChange={(e) => set("name", e.target.value)} placeholder="First name" />
        </label>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
          <legend className="small" style={{ fontWeight: 700, marginBottom: 6 }}>Your goal</legend>
          <div className="chips">
            {GOALS.map((g) => (
              <label className="chip" key={g.v}>
                <input type="radio" name="goal" checked={f.goal === g.v} onChange={() => set("goal", g.v)} />
                <span>{g.l}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="row" style={{ alignItems: "end" }}>
          <label className="field" style={{ flex: "1 1 120px" }}>
            Current weight (kg)
            <input type="number" inputMode="decimal" step="0.1" min={25} max={300} required value={f.weightKg} onChange={(e) => set("weightKg", Number(e.target.value))} />
          </label>
          {f.goal !== "maintain" && (
            <label className="field" style={{ flex: "1 1 120px" }}>
              Target weight (kg)
              <input type="number" inputMode="decimal" step="0.1" min={25} max={300} value={f.targetWeightKg ?? ""} placeholder={preview ? (f.goal === "gain" ? preview.range.min : preview.range.max).toFixed(0) : ""} onChange={(e) => set("targetWeightKg", e.target.value ? Number(e.target.value) : null)} />
            </label>
          )}
        </div>

        <div>
          <div className="spread">
            <span className="small" style={{ fontWeight: 700 }}>Height</span>
            <button type="button" className="ghost small" style={{ minHeight: 32, padding: "0 12px" }} onClick={() => { setDirty(true); setImperial((v) => !v); }}>
              Use {imperial ? "cm" : "feet & inches"}
            </button>
          </div>
          {imperial ? (
            <div className="row" style={{ marginTop: 6 }}>
              <input aria-label="Feet" type="number" min={4} max={7} value={ft} onChange={(e) => set("heightCm", Math.round((Number(e.target.value) * 30.48 + inch * 2.54) * 2) / 2)} style={{ flex: 1 }} />
              <span>ft</span>
              <input aria-label="Inches" type="number" min={0} max={11} value={inch} onChange={(e) => set("heightCm", Math.round((ft * 30.48 + Number(e.target.value) * 2.54) * 2) / 2)} style={{ flex: 1 }} />
              <span>in</span>
            </div>
          ) : (
            <input aria-label="Height in cm" style={{ marginTop: 6 }} type="number" inputMode="decimal" step="0.5" min={120} max={230} required value={f.heightCm} onChange={(e) => set("heightCm", Number(e.target.value))} />
          )}
        </div>

        <div className="row">
          <label className="field" style={{ flex: "1 1 100px" }}>
            Age
            <input type="number" inputMode="numeric" min={13} max={100} required value={f.age} onChange={(e) => set("age", Number(e.target.value))} />
          </label>
          <label className="field" style={{ flex: "1 1 140px" }}>
            Sex <span className="tiny">for the calorie formula</span>
            <select value={f.sex} onChange={(e) => set("sex", e.target.value as "female" | "male")}>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </label>
        </div>

        <label className="field">
          Daily activity
          <select value={f.activity} onChange={(e) => set("activity", Number(e.target.value))}>
            {ACTIVITY.map((a) => (
              <option key={a.value} value={a.value}>{a.label} ({a.hint})</option>
            ))}
          </select>
        </label>

        {f.goal !== "maintain" && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small" style={{ fontWeight: 700, marginBottom: 6 }}>Pace</legend>
            <div className="chips">
              {PACES.map((p) => (
                <label className="chip" key={p.v}>
                  <input type="radio" name="pace" checked={f.pace === p.v} onChange={() => set("pace", p.v)} />
                  <span>{p.l}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 700, marginBottom: 6 }}>How do you eat?</legend>
          <div className="chips">
            {DIETS.map((d) => (
              <label className="chip" key={d.v}>
                <input type="radio" name="diet" checked={f.diet === d.v} onChange={() => set("diet", d.v)} />
                <span>{d.l}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="card stack" style={{ position: "sticky", top: 16 }}>
        <span className="tiny">Your daily goal</span>
        <div style={{ fontFamily: "var(--font-head)", fontSize: "clamp(44px,7vw,60px)", fontWeight: 700, color: "var(--sage-deep)", lineHeight: 1 }} className="num">
          {preview ? preview.t.kcal.toLocaleString() : "…"} <span style={{ fontSize: 20 }}>kcal</span>
        </div>
        {preview && (
          <>
            <div className="row">
              <span className="pill">Protein {preview.t.protein} g</span>
              <span className="pill lav">Carbs {preview.t.carbs} g</span>
              <span className="pill peach">Fat {preview.t.fat} g</span>
            </div>
            <p className="small muted">
              Your body uses about {preview.t.tdee.toLocaleString()} kcal a day.{" "}
              {f.goal === "maintain"
                ? "Eating around that keeps your weight steady."
                : `${f.goal === "gain" ? "Adding" : "Eating"} ${Math.abs(preview.t.adjustment)} kcal ${f.goal === "gain" ? "on top" : "less"} should ${f.goal} about ${Math.abs(preview.t.weeklyChangeKg).toFixed(2)} kg a week.`}
              {preview.weeks ? ` At this pace you could reach ${f.targetWeightKg} kg in about ${preview.weeks} weeks.` : ""}
            </p>
            {preview.t.floorApplied && <p className="small" style={{ color: "var(--peach)" }}>We kept your goal at a safe minimum, so the pace will be a little slower.</p>}
            <p className="tiny">
              BMI {preview.t.bmi.toFixed(1)} · healthy weight for your height: {preview.range.min.toFixed(0)} to {preview.range.max.toFixed(0)} kg
            </p>
          </>
        )}
        {restored && <p className="tiny">Your unsaved changes were kept. Press save to keep them for good.</p>}
        {error && <p className="error small">{error}</p>}
        <button className="primary" disabled={saving}>{saving ? "Saving…" : mode === "onboarding" ? "Start my plan" : "Save changes"}</button>
      </div>
    </form>
  );
}
