"use client";

import { useCallback, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** False on the server and during hydration, true once the client has taken over. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
}

const LOCAL_CHANGE = "cavatale:local-storage";
/** Fallback when localStorage throws (private mode, blocked storage). */
const memory = new Map<string, string | null>();

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(LOCAL_CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LOCAL_CHANGE, onChange);
  };
}

export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export function writeLocal(key: string, value: string | null) {
  memory.set(key, value);
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* memory fallback keeps the session consistent */
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE));
}

/**
 * A localStorage entry as React state. `undefined` on the server and during
 * hydration (not known yet), `null` when absent.
 */
export function useLocalStorage(
  key: string
): [string | null | undefined, (value: string | null) => void] {
  const value = useSyncExternalStore<string | null | undefined>(
    subscribeStorage,
    () => readLocal(key),
    () => undefined
  );
  const set = useCallback((next: string | null) => writeLocal(key, next), [key]);
  return [value, set];
}

function subscribeLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

/** window.location.search, or "" on the server and during hydration. */
export function useLocationSearch(): string {
  return useSyncExternalStore(
    subscribeLocation,
    () => window.location.search,
    () => ""
  );
}
