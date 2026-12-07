import { useEffect, useState } from "react";
import { getWeatherForCity, type WeatherSnapshot } from "@/lib/weather";
import type { QualityProfile } from "@/types/contracts";

interface WeatherCacheEntry {
  snapshot: WeatherSnapshot | null;
  fetchedAt: number;
  error: string | null;
}

interface CityChannel {
  subscribers: Set<{
    profile: QualityProfile;
    callback: (state: { weather: WeatherSnapshot | null; loading: boolean; error: string | null }) => void;
  }>;
  timerId: number | null;
  activeTtlMs: number | null;
  inFlight: boolean;
}

const cache = new Map<string, WeatherCacheEntry>();
const channels = new Map<string, CityChannel>();

function getRefreshIntervalMs(profile: QualityProfile): number {
  return profile === "power-saver" ? 30 * 60 * 1000 : 15 * 60 * 1000;
}

function notifyCity(city: string, loading: boolean): void {
  const channel = channels.get(city);
  if (!channel) return;
  const entry = cache.get(city);
  const payload = {
    weather: entry?.snapshot ?? null,
    loading,
    error: entry?.error ?? null,
  };
  for (const sub of channel.subscribers) {
    sub.callback(payload);
  }
}

async function refreshCity(city: string, ttlMs: number, force = false): Promise<void> {
  const channel = channels.get(city);
  if (!channel || channel.inFlight || channel.subscribers.size === 0) return;

  const existing = cache.get(city);
  if (!force && existing && Date.now() - existing.fetchedAt < ttlMs) {
    notifyCity(city, false);
    return;
  }

  channel.inFlight = true;
  if (!existing) {
    notifyCity(city, true);
  }

  try {
    const next = await getWeatherForCity(city);
    cache.set(city, { snapshot: next, fetchedAt: Date.now(), error: null });
  } catch (err) {
    cache.set(city, {
      snapshot: existing?.snapshot ?? null,
      fetchedAt: Date.now(),
      error: err instanceof Error ? err.message : "Weather unavailable",
    });
  } finally {
    channel.inFlight = false;
    notifyCity(city, false);
  }
}

function recomputeCityChannel(city: string): void {
  if (typeof window === "undefined") return;
  const channel = channels.get(city);
  if (!channel) return;

  if (channel.subscribers.size === 0) {
    if (channel.timerId !== null) {
      window.clearInterval(channel.timerId);
    }
    channels.delete(city);
    return;
  }

  let minTtl = 30 * 60 * 1000;
  for (const sub of channel.subscribers) {
    const candidate = getRefreshIntervalMs(sub.profile);
    if (candidate < minTtl) minTtl = candidate;
  }

  if (channel.timerId !== null && channel.activeTtlMs === minTtl) {
    return;
  }

  if (channel.timerId !== null) {
    window.clearInterval(channel.timerId);
  }
  channel.activeTtlMs = minTtl;
  channel.timerId = window.setInterval(() => {
    void refreshCity(city, minTtl, true);
  }, minTtl);
}

/**
 * Shared weather hook with city-level caching, single-timer channel consolidation,
 * and suspended-aware refresh.
 */
export function useSharedWeather(
  city: string,
  profile: QualityProfile = "balanced",
  suspended = false,
): { weather: WeatherSnapshot | null; loading: boolean; error: string | null } {
  const normalizedCity = city.trim() || "Navi Mumbai";
  const initialEntry = cache.get(normalizedCity);

  const [state, setState] = useState<{
    weather: WeatherSnapshot | null;
    loading: boolean;
    error: string | null;
  }>(() => ({
    weather: initialEntry?.snapshot ?? null,
    loading: !initialEntry,
    error: initialEntry?.error ?? null,
  }));

  useEffect(() => {
    if (suspended) return;

    let channel = channels.get(normalizedCity);
    if (!channel) {
      channel = {
        subscribers: new Set(),
        timerId: null,
        activeTtlMs: null,
        inFlight: false,
      };
      channels.set(normalizedCity, channel);
    }

    const sub = {
      profile,
      callback: setState,
    };
    channel.subscribers.add(sub);
    recomputeCityChannel(normalizedCity);
    void refreshCity(normalizedCity, getRefreshIntervalMs(profile), false);

    return () => {
      const current = channels.get(normalizedCity);
      if (!current) return;
      current.subscribers.delete(sub);
      recomputeCityChannel(normalizedCity);
    };
  }, [normalizedCity, profile, suspended]);

  return state;
}
