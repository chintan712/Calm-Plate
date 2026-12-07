"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./nav.module.css";

const ITEMS = [
  { href: "/today", label: "Today", d: "M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z" },
  { href: "/progress", label: "Progress", d: "M4 19h16M7 16v-5M12 16V7M17 16v-8" },
  { href: "/plan", label: "Meal plan", d: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h4" },
  { href: "/settings", label: "Settings", d: "M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 01-.1 1.2l2 1.6-2 3.4-2.4-1a7 7 0 01-2 1.2L14 21h-4l-.5-2.6a7 7 0 01-2-1.2l-2.4 1-2-3.4 2-1.6A7 7 0 015 12c0-.4 0-.8.1-1.2l-2-1.6 2-3.4 2.4 1a7 7 0 012-1.2L10 3h4l.5 2.6a7 7 0 012 1.2l2.4-1 2 3.4-2 1.6c.1.4.1.8.1 1.2z" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className={styles.nav} aria-label="Main">
      <Link href="/today" className={styles.brand}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="var(--sage)" strokeWidth="3" strokeDasharray="42 60" strokeLinecap="round" transform="rotate(-90 12 12)" />
          <circle cx="12" cy="12" r="4" fill="var(--peach)" />
        </svg>
        Calm Plate
      </Link>
      <div className={styles.links}>
        {ITEMS.map((i) => {
          const active = path === i.href || path.startsWith(i.href + "/");
          return (
            <Link key={i.href} href={i.href} className={styles.link} aria-current={active ? "page" : undefined}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={i.d} />
              </svg>
              <span>{i.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
