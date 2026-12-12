import { useCallback, useState } from "react";

/** Starred reports are kept on this PC, under a namespaced key. */
export const FAVOURITES_KEY = "bb.reports.favourites";

export function readFavourites(): string[] {
  try {
    const raw = localStorage.getItem(FAVOURITES_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

function writeFavourites(keys: string[]): void {
  try {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(keys));
  } catch {
    // storage unavailable: the stars last for this visit only
  }
}

export function useFavourites(): { favourites: string[]; isFavourite: (key: string) => boolean; toggle: (key: string) => void } {
  const [favourites, setFavourites] = useState<string[]>(readFavourites);
  const toggle = useCallback((key: string) => {
    setFavourites((current) => {
      const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
      writeFavourites(next);
      return next;
    });
  }, []);
  const isFavourite = useCallback((key: string) => favourites.includes(key), [favourites]);
  return { favourites, isFavourite, toggle };
}
