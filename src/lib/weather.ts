export interface WeatherSnapshot {
  city: string;
  temperature: number;
  apparent: number;
  humidity: number;
  wind: number;
  weatherCode: number;
  icon: string;
  label: string;
  sunrise: string | null;
  sunset: string | null;
  timezone: string;
}
interface GeocodingResponse {
  results?: Array<{ name: string; admin1?: string; latitude: number; longitude: number }>;
}
interface ForecastResponse {
  current?: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number };
  daily?: { sunrise?: string[]; sunset?: string[] };
  timezone?: string;
}
const cache = new Map<string, { expiresAt: number; value: WeatherSnapshot }>();
const pending = new Map<string, Promise<WeatherSnapshot>>();
function describeWeather(code: number): { label: string; icon: string } {
  if (code === 0) return { label: "Clear sky", icon: "☀️" };
  if (code <= 3) return { label: "Partly cloudy", icon: "⛅" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "🌫️" };
  if (code <= 57) return { label: "Drizzle", icon: "🌦️" };
  if (code <= 67) return { label: "Rain", icon: "🌧️" };
  if (code <= 77) return { label: "Snow", icon: "❄️" };
  if (code <= 82) return { label: "Rain showers", icon: "🌦️" };
  if (code <= 86) return { label: "Snow showers", icon: "🌨️" };
  if (code >= 95) return { label: "Thunderstorm", icon: "⛈️" };
  return { label: "Cloudy", icon: "☁️" };
}
export async function getWeatherForCity(cityInput: string): Promise<WeatherSnapshot | null> {
  const city = cityInput.trim().slice(0, 80);
  if (!city) return null;
  const key = city.toLocaleLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const active = pending.get(key);
  if (active) return active;
  const request = (async () => {
    const geocodeUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geocodeUrl.search = new URLSearchParams({ name: city, count: "1", language: "en", format: "json" }).toString();
    const geoResponse = await fetch(geocodeUrl, { headers: { Accept: "application/json" } });
    if (!geoResponse.ok) throw new Error("Location lookup failed.");
    const geocode = await geoResponse.json() as GeocodingResponse;
    const place = geocode.results?.[0];
    if (!place) throw new Error("City not found. Check widget settings.");
    const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
    forecastUrl.search = new URLSearchParams({
      latitude: String(place.latitude), longitude: String(place.longitude),
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
      daily: "sunrise,sunset", timezone: "auto", forecast_days: "1",
    }).toString();
    const response = await fetch(forecastUrl, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Weather forecast unavailable.");
    const forecast = await response.json() as ForecastResponse;
    const current = forecast.current;
    if (!current) throw new Error("Weather data is unavailable for this location.");
    const description = describeWeather(current.weather_code);
    const value: WeatherSnapshot = {
      city: [place.name, place.admin1].filter(Boolean).join(", "),
      temperature: current.temperature_2m,
      apparent: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      wind: current.wind_speed_10m,
      weatherCode: current.weather_code,
      icon: description.icon, label: description.label,
      sunrise: forecast.daily?.sunrise?.[0] ?? null,
      sunset: forecast.daily?.sunset?.[0] ?? null,
      timezone: forecast.timezone ?? "UTC",
    };
    cache.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, value });
    return value;
  })();
  pending.set(key, request);
  try { return await request; } finally { pending.delete(key); }
}
