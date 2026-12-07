import { useEffect, useState } from "react";
import { getWeatherForCity, type WeatherSnapshot } from "@/lib/weather";
import type { QualityProfile } from "@/types/contracts";

interface WeatherCacheEntry {
  snapshot: WeatherSnapshot | null;
  fetchedAt: number;
}

const cache = new Map<string, WeatherCacheEntry>();

function getRefreshIntervalMs(profile: QualityProfile): number {
  return profile === "power-saver" ? 30 * 60 * 1000 : 15 * 60 * 1000;
}

/**
 * Shared weather hook with city-level caching and suspended-aware refresh.
 */
export function useSharedWeather(
  city: string,
  profile: QualityProfile = "balanced",
  suspended = false,
): { weather: WeatherSnapshot | null; loading: boolean; error: string | null } {
  const normalizedCity = city.trim() || "Navi Mumbai";
  const cached = cache.get(normalizedCity)?.snapshot ?? null;

  const [weather, setWeather] = useState<WeatherSnapshot | null>(cached);
  const [loading, setLoading] = useState<boolean>(cached === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (suspended) return;

    let cancelled = false;
    const ttlMs = getRefreshIntervalMs(profile);

    const refresh = async (force = false) => {
      const existing = cache.get(normalizedCity);
      if (!force && existing && Date.now() - existing.fetchedAt < ttlMs) {
        if (!cancelled) {
          setWeather(existing.snapshot);
          setLoading(false);
          setError(null);
        }
        return;
      }
      if (!existing && !cancelled) {
        setLoading(true);
      }
      try {
        const next = await getWeatherForCity(normalizedCity);
        cache.set(normalizedCity, { snapshot: next, fetchedAt: Date.now() });
        if (!cancelled) {
          setWeather(next);
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Weather unavailable");
          setLoading(false);
        }
      }
    };

    void refresh(false);
    const id = window.setInterval(() => void refresh(true), ttlMs);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [normalizedCity, profile, suspended]);

  return { weather, loading, error };
}
