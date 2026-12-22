"use client";

import { useCallback, useSyncExternalStore } from "react";

export type Locale = "ja" | "en";

const STORAGE_KEY = "alt-content-hub:locale";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getSnapshot(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "en" ? "en" : "ja";
  } catch {
    return "ja";
  }
}

function getServerSnapshot(): Locale {
  return "ja";
}

export function setAppLocale(next: Locale) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore storage quota / privacy mode errors
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
  }
  listeners.forEach((listener) => listener());
}

export function useLanguage() {
  const locale = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  const setLocale = useCallback((next: Locale) => {
    setAppLocale(next);
  }, []);

  const t = useCallback(
    (ja: string, en: string) => (locale === "en" ? en : ja),
    [locale]
  );

  return { locale, setLocale, t };
}

export function BilingualText({ ja, en }: { ja: string; en: string }) {
  const { locale } = useLanguage();
  return <>{locale === "en" ? en : ja}</>;
}
