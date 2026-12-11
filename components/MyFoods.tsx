"use client";
// The user's own food list, learned from what they log. Removing a food makes the next
// estimate for it come from the AI again, which then saves the new value.
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { UserFood } from "@/lib/foods";
import styles from "./today.module.css";

const fmt = (v: number) => String(Math.round(v * 10) / 10);

export default function MyFoods({ foods }: { foods: UserFood[] }) {
  const router = useRouter();
  const [removing, setRemoving] = useState("");
  const [error, setError] = useState("");

  async function remove(f: UserFood) {
    const id = `${f.key}|${f.unit}`;
    setRemoving(id);
    setError("");
    const res = await fetch(`/api/foods?key=${encodeURIComponent(f.key)}&unit=${encodeURIComponent(f.unit)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setError("Couldn’t remove that. Check your connection and try again.");
    router.refresh();
    setRemoving("");
  }

  return (
    <section className="card stack" style={{ gap: 10 }}>
      <div>
        <h2>My foods</h2>
        <p className="muted small" style={{ marginTop: 4 }}>
          Learned from what you log. When a dish uses only these, it’s worked out from your values with no AI. Remove one if
          its numbers look wrong.
        </p>
      </div>
      {!foods.length && <p className="tiny">Nothing yet. Log a meal and its foods will show up here.</p>}
      {foods.map((f) => {
        const id = `${f.key}|${f.unit}`;
        return (
          <div className={styles.item} key={id} style={{ opacity: removing === id ? 0.4 : 1 }}>
            <div>
              {f.name}
              <small>
                per {f.unit} · P {fmt(f.protein)} g · C {fmt(f.carbs)} g · F {fmt(f.fat)} g
              </small>
            </div>
            <span className="num small">{fmt(f.kcal)} kcal</span>
            <button aria-label={`Remove ${f.name}`} onClick={() => remove(f)} disabled={removing === id}>×</button>
          </div>
        );
      })}
      {error && <p className="error small">{error}</p>}
    </section>
  );
}
