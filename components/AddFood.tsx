"use client";
// Describe or photograph a meal → review Claude's estimate → adjust portions → save.
// Nothing is saved until the user presses "Add to log", so a wrong guess costs nothing.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MEALS, type MealId } from "@/lib/meals";
import { clearDraft, flushDraft, loadDraft, saveDraft } from "@/lib/drafts";
import type { Ingredient } from "@/lib/validate";
import styles from "./today.module.css";

// ingredients: what the dish is made of (totals per part); saving them teaches the user's own food list.
// mine: worked out from the user's saved foods, with no AI call.
type Item = {
  name: string;
  portion: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  ingredients?: Ingredient[];
  mine?: boolean;
};
type Photo = { url: string; b64: string };
type Draft = Item & { key: string; factor: number };
// What gets kept while the user is away. Photos are stored once, as base64.
type Snapshot = { text: string; photos: string[]; meal: MealId; drafts: Draft[]; note: string; source: "ai" | "cache" | "manual"; review: boolean };
const toPhoto = (b64: string): Photo => ({ b64, url: `data:image/jpeg;base64,${b64}` });

const MAX_PHOTOS = 6;
const MAX_SIDE = 1024; // px: plenty for recognising food, and keeps AI image costs low

/** Shrink a photo in the browser and return base64 JPEG (without the data: prefix). */
function shrink(file: File): Promise<Photo | null> {
  return new Promise((resolve) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(src);
      const dataUrl = c.toDataURL("image/jpeg", 0.8);
      resolve({ url: dataUrl, b64: dataUrl.split(",")[1] });
    };
    img.onerror = () => {
      URL.revokeObjectURL(src);
      resolve(null);
    };
    img.src = src;
  });
}

const r1 = (v: number) => Math.round(v * 10) / 10;
// Amounts and nutrients scale together, so the per-unit values learned from them stay the same.
const scaleIngredient = (g: Ingredient, f: number): Ingredient => ({
  ...g,
  qty: Math.round(g.qty * f * 100) / 100,
  kcal: r1(g.kcal * f),
  protein: r1(g.protein * f),
  carbs: r1(g.carbs * f),
  fat: r1(g.fat * f),
  fiber: r1(g.fiber * f),
});

const scale = (i: Draft) => ({
  ingredients: i.ingredients?.map((g) => scaleIngredient(g, i.factor)),
  name: i.name,
  portion: i.factor === 1 ? i.portion : `${i.portion} ×${i.factor}`,
  kcal: Math.round(i.kcal * i.factor),
  protein: Math.round(i.protein * i.factor * 10) / 10,
  carbs: Math.round(i.carbs * i.factor * 10) / 10,
  fat: Math.round(i.fat * i.factor * 10) / 10,
  fiber: Math.round(i.fiber * i.factor * 10) / 10,
});

export default function AddFood({ day, defaultMeal }: { day: string; defaultMeal: MealId }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [meal, setMeal] = useState<MealId>(defaultMeal);
  const [phase, setPhase] = useState<"idle" | "estimating" | "review" | "saving">("idle");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [note, setNote] = useState("");
  const [source, setSource] = useState<"ai" | "cache" | "manual">("manual");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [manual, setManual] = useState({ name: "", kcal: "", protein: "" });
  const textRef = useRef<HTMLTextAreaElement>(null);

  // Keep unfinished work through tab switches, reloads and phone locks (one draft per day).
  const draftKey = `addfood.${day}`;
  const [loaded, setLoaded] = useState(false);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const d = loadDraft<Snapshot>(draftKey);
    if (d) {
      setText(d.text ?? "");
      setPhotos((d.photos ?? []).map(toPhoto));
      if (d.meal) setMeal(d.meal);
      setDrafts(d.drafts ?? []);
      setNote(d.note ?? "");
      setSource(d.source ?? "manual");
      setPhase(d.review ? "review" : "idle");
      setRestored(true);
    }
    setLoaded(true);
    return () => flushDraft(draftKey); // leaving the page: write immediately
  }, [draftKey]);

  const inReview = phase === "review" || phase === "saving";
  useEffect(() => {
    if (!loaded) return;
    if (!text.trim() && !photos.length && !drafts.length && !inReview) return clearDraft(draftKey);
    const snap: Snapshot = { text, photos: photos.map((p) => p.b64), meal, drafts, note, source, review: inReview };
    saveDraft(draftKey, snap, (s) => ({ ...s, photos: [] })); // if storage is full, keep everything but photos
  }, [loaded, draftKey, text, photos, meal, drafts, note, source, inReview]);

  async function onPick(files: FileList | null) {
    if (!files) return;
    setError("");
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) setError(`Up to ${MAX_PHOTOS} photos per meal. The first ${room} were added.`);
    const shrunk = (await Promise.all(list.map(shrink))).filter((p): p is Photo => p !== null);
    if (shrunk.length < list.length) setError("One photo couldn’t be read. iPhone HEIC photos may need to be JPG.");
    setPhotos((p) => [...p, ...shrunk]);
  }

  async function estimate() {
    if (!text.trim() && !photos.length) {
      textRef.current?.focus();
      return;
    }
    setPhase("estimating");
    setError("");
    const res = await fetch("/api/estimate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, images: photos.map((p) => p.b64) }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok || !data) {
      setError(data?.error ?? "Couldn’t reach the server. Check your connection.");
      setPhase("idle");
      return;
    }
    const items: Item[] = data.items ?? [];
    setDrafts(items.map((i, n) => ({ ...i, key: `${Date.now()}-${n}`, factor: 1 })));
    const mine = Number(data.mine) || 0;
    const fromMine = mine ? `${mine === items.length ? "Worked out" : `${mine} of ${items.length} worked out`} from your saved foods, no AI needed.` : "";
    setNote([fromMine, data.note].filter(Boolean).join(" "));
    setSource(data.source ?? "ai");
    setPhase("review");
  }

  function addManual(e: React.FormEvent) {
    e.preventDefault();
    const kcal = Number(manual.kcal);
    const name = manual.name.trim();
    if (!name || !(kcal >= 0)) return;
    const protein = Number(manual.protein) || 0;
    // Saved as "1 serving" of this food, so typing the same name later reuses these numbers.
    const ingredients: Ingredient[] = [{ food: name.toLowerCase(), qty: 1, unit: "serving", kcal, protein, carbs: 0, fat: 0, fiber: 0 }];
    setDrafts((d) => [...d, { key: `m-${Date.now()}`, name, portion: "1 serving", kcal, protein, carbs: 0, fat: 0, fiber: 0, ingredients, factor: 1 }]);
    if (phase !== "review") {
      setPhase("review");
      setSource("manual");
    }
    setManual({ name: "", kcal: "", protein: "" });
  }

  async function save() {
    if (!drafts.length) return;
    setPhase("saving");
    const items = drafts.map(scale);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ day, meal, source, items }),
    }).catch(() => null);
    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      setError(data?.error ?? "Couldn’t save. Check your connection and try again.");
      setPhase("review");
      return;
    }
    const total = items.reduce((a, i) => a + i.kcal, 0);
    setToast(`Added ${items.length} item${items.length > 1 ? "s" : ""} · ${total.toLocaleString()} kcal`);
    setTimeout(() => setToast(""), 2600);
    reset();
    router.refresh(); // re-runs the server page so the ring, log and insight update
  }

  function reset() {
    clearDraft(draftKey);
    setRestored(false);
    setText("");
    setPhotos([]);
    setDrafts([]);
    setNote("");
    setPhase("idle");
  }

  const reviewTotal = drafts.reduce((a, d) => a + d.kcal * d.factor, 0);

  return (
    <div className="card stack" style={{ gap: 14 }}>
      <div className="spread">
        <h2>What did you eat?</h2>
        <select aria-label="Meal" value={meal} onChange={(e) => setMeal(e.target.value as MealId)} style={{ width: "auto", minHeight: 40 }}>
          {MEALS.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </div>
      {restored && <p className="tiny" style={{ marginTop: -6 }}>We kept what you were adding, so you can carry on.</p>}

      {phase !== "review" && phase !== "saving" && (
        <>
          <textarea
            ref={textRef}
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && estimate()}
            placeholder={"One dish per line, e.g.\n2 rotis with ghee\na bowl of dal\na cup of milk, 2 slices bread"}
          />
          <p className="tiny" style={{ marginTop: -6 }}>Put each dish on its own line. Everything on a line counts as one dish.</p>
          <div className={styles.photos}>
            {photos.map((p, i) => (
              <div className={styles.thumb} key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`Meal photo ${i + 1}`} />
                <button aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className={styles.addPhoto} title="Add photos">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                <input type="file" accept="image/*" multiple aria-label="Add meal photos" onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />
              </label>
            )}
            <span className="tiny">{photos.length ? `${photos.length}/${MAX_PHOTOS} photos` : "Add up to 6 photos at once"}</span>
          </div>
          <div className="row">
            <button className="primary" onClick={estimate} disabled={phase === "estimating"} style={{ flex: "1 1 200px" }}>
              {phase === "estimating" ? (
                <>Reading your plate <span className={styles.thinking} aria-hidden="true"><i /><i /><i /></span></>
              ) : (
                "Estimate nutrition"
              )}
            </button>
            <button className="ghost" onClick={() => { setPhase("review"); setSource("manual"); }}>Add manually</button>
          </div>
        </>
      )}

      {(phase === "review" || phase === "saving") && (
        <div className={styles.review}>
          <div className="spread">
            <strong>Check and adjust</strong>
            <span className="num" style={{ fontWeight: 800 }}>{Math.round(reviewTotal).toLocaleString()} kcal</span>
          </div>
          {note && <p className="tiny">{note}</p>}
          {source === "cache" && drafts.some((d) => !d.mine && !d.key.startsWith("m-")) && (
            <p className="tiny">Instant estimate: recognised from before, no AI needed.</p>
          )}
          {drafts.map((d) => (
            <div className={styles.rItem} key={d.key}>
              <div>
                <strong>{d.name}</strong>
                {d.mine && <span className="tiny" style={{ marginLeft: 8, color: "var(--sage)", fontWeight: 700 }}>your values</span>}
                <div className="tiny">
                  {d.portion} · {d.factor === 1 ? "as described" : `×${d.factor}`} · P {Math.round(d.protein * d.factor)} g
                </div>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <span className="num" style={{ fontWeight: 700 }}>{Math.round(d.kcal * d.factor)} kcal</span>
                <button className="icon-btn ghost" style={{ border: 0, minHeight: 36, width: 36 }} aria-label={`Remove ${d.name}`} onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}>×</button>
              </div>
              <input
                type="range"
                min={0.25}
                max={2.5}
                step={0.25}
                value={d.factor}
                aria-label={`Portion size for ${d.name}`}
                onChange={(e) => setDrafts((ds) => ds.map((x) => (x.key === d.key ? { ...x, factor: Number(e.target.value) } : x)))}
              />
            </div>
          ))}
          {!drafts.length && <p className="tiny">Nothing here yet. Add an item below.</p>}

          <form onSubmit={addManual} className="row" style={{ gap: 8 }}>
            <input placeholder="Item" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} style={{ flex: "2 1 140px" }} />
            <input placeholder="kcal" inputMode="numeric" value={manual.kcal} onChange={(e) => setManual({ ...manual, kcal: e.target.value })} style={{ flex: "1 1 70px" }} />
            <input placeholder="protein g" inputMode="decimal" value={manual.protein} onChange={(e) => setManual({ ...manual, protein: e.target.value })} style={{ flex: "1 1 80px" }} />
            <button type="submit" className="ghost">Add</button>
          </form>

          <div className="row">
            <button className="primary" onClick={save} disabled={!drafts.length || phase === "saving"} style={{ flex: "1 1 200px" }}>
              {phase === "saving" ? "Saving…" : "Add to log"}
            </button>
            <button className="ghost" onClick={reset}>Cancel</button>
          </div>
        </div>
      )}

      {error && <p className="error small">{error}</p>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
