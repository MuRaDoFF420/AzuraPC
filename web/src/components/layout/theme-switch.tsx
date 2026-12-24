"use client";

import { useSyncExternalStore } from "react";

function subscribe(update: () => void) {
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const lightEnabled = () => document.documentElement.dataset.theme === "light";

function toggle() {
  const theme = lightEnabled() ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("azurapc.theme", theme); }
  catch { /* Keep the choice for this document when storage is blocked. */ }
}

export function ThemeSwitch() {
  const light = useSyncExternalStore(subscribe, lightEnabled, () => false);
  return (
    <button type="button" className="theme-switch" aria-label="Açıq mövzu"
      aria-pressed={light} title={light ? "Tünd mövzuya keç" : "Açıq mövzuya keç"} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <g className="sun">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        </g>
        <path className="moon" d="M21 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 10 10Z" />
      </svg>
    </button>
  );
}
