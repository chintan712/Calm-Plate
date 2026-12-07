"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MEALS } from "@/lib/meals";
import type { Entry } from "@/lib/data";
import styles from "./today.module.css";

export default function FoodLog({ entries }: { entries: Entry[] }) {
  const router = useRouter();
  const [removing, setRemoving] = useState<number | null>(null);

  async function remove(id: number) {
    setRemoving(id);
    await fetch(`/api/entries?id=${id}`, { method: "DELETE" });
    router.refresh();
    setRemoving(null);
  }

  if (!entries.length) {
    return <p className="muted small" style={{ paddingTop: 8 }}>Your plate is empty for this day. Add your first meal above — even a cup of chai counts.</p>;
  }

  return (
    <div>
      {MEALS.filter((m) => entries.some((e) => e.meal === m.id)).map((m) => {
        const items = entries.filter((e) => e.meal === m.id);
        const kcal = items.reduce((a, i) => a + i.kcal, 0);
        return (
          <section className={styles.meal} key={m.id}>
            <h3>
              <span>{m.label}</span>
              <span className="num">{Math.round(kcal).toLocaleString()} kcal</span>
            </h3>
            {items.map((i) => (
              <div className={styles.item} key={i.id} style={{ opacity: removing === i.id ? 0.4 : 1 }}>
                <div>
                  {i.name}
                  <small>
                    {i.portion} · P {Math.round(i.protein)} g · C {Math.round(i.carbs)} g · F {Math.round(i.fat)} g
                  </small>
                </div>
                <span className="num small">{Math.round(i.kcal)} kcal</span>
                <button aria-label={`Remove ${i.name}`} onClick={() => remove(i.id)} disabled={removing === i.id}>×</button>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
