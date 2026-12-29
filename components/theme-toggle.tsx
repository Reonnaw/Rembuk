"use client";

import { useSyncExternalStore } from "react";

const CHANGE = "rembuk-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  return () => window.removeEventListener(CHANGE, onChange);
}

const isDark = () => document.documentElement.dataset.theme === "dark";

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("rembuk-theme", next);
    } catch {
      // Storage can be blocked. The theme still applies to this page.
    }
    window.dispatchEvent(new Event(CHANGE));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="min-h-11 px-2 text-sm text-muted hover:text-ink"
    >
      {dark ? "Light theme" : "Dark theme"}
    </button>
  );
}
