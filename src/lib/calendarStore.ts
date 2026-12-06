export interface ImportedCalendarEvent {
  id: string;
  title: string;
  startAt: number;
  endAt: number | null;
  allDay: boolean;
}

const STORAGE_KEY = "atmos.calendar-events.v1";
const MAX_FILE_BYTES = 1_000_000;
const MAX_EVENTS = 300;

function unfoldLines(source: string): string[] {
  const lines: string[] = [];
  for (const line of source.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (/^[ \t]/.test(line) && lines.length > 0) {
      lines[lines.length - 1] = (lines[lines.length - 1] ?? "") + line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function unescapeText(value: string): string {
  return value
    .replace(/\\[nN]/g, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, 180);
}

function property(lines: string[], name: string): { header: string; value: string } | null {
  const prefix = name.toUpperCase();
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const header = line.slice(0, colon);
    if (header.split(";")[0]?.toUpperCase() === prefix) {
      return { header, value: line.slice(colon + 1).trim() };
    }
  }
  return null;
}

function zonedDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): Date {
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = target;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(guess));
    const read = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    const represented = Date.UTC(
      read("year"),
      read("month") - 1,
      read("day"),
      read("hour"),
      read("minute"),
      read("second"),
    );
    const adjustment = target - represented;
    guess += adjustment;
    if (adjustment === 0) break;
  }
  return new Date(guess);
}

function parseIcsDate(header: string, rawValue: string): { date: Date; allDay: boolean } | null {
  const value = rawValue.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return { date: new Date(Number(y), Number(m) - 1, Number(d)), allDay: true };
  }

  const dateTime = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(value);
  if (!dateTime) return null;
  const [, y, m, d, hh, mm, ss, utc] = dateTime;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const hour = Number(hh);
  const minute = Number(mm);
  const second = Number(ss);
  if (![year, month, day, hour, minute, second].every(Number.isFinite)) return null;

  if (utc) {
    return { date: new Date(Date.UTC(year, month - 1, day, hour, minute, second)), allDay: false };
  }
  const tzid = /(?:^|;)TZID=([^;:]+)/i.exec(header)?.[1]?.replace(/^"(.*)"$/, "$1");
  if (tzid) {
    try {
      return { date: zonedDate(year, month, day, hour, minute, second, tzid), allDay: false };
    } catch {
      // Invalid/unsupported TZID falls back to the device's local timezone.
    }
  }
  return { date: new Date(year, month - 1, day, hour, minute, second), allDay: false };
}

export function parseCalendarIcs(source: string, maxEvents = MAX_EVENTS): ImportedCalendarEvent[] {
  if (new TextEncoder().encode(source).byteLength > MAX_FILE_BYTES) {
    throw new Error("Calendar files must be 1 MB or smaller.");
  }

  const lines = unfoldLines(source);
  const events: ImportedCalendarEvent[] = [];
  let current: string[] | null = null;

  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = [];
      continue;
    }
    if (upper === "END:VEVENT" && current) {
      const startProperty = property(current, "DTSTART");
      const titleProperty = property(current, "SUMMARY");
      const cancelled = property(current, "STATUS")?.value.toUpperCase() === "CANCELLED";
      if (startProperty && !cancelled) {
        const start = parseIcsDate(startProperty.header, startProperty.value);
        if (start) {
          const endProperty = property(current, "DTEND");
          const end = endProperty ? parseIcsDate(endProperty.header, endProperty.value) : null;
          const title = unescapeText(titleProperty?.value ?? "") || "Untitled event";
          const uid = property(current, "UID")?.value.trim();
          const id = (uid || (String(start.date.getTime()) + "-" + title))
            .replace(/[^\w.@+-]/g, "_")
            .slice(0, 180);
          events.push({
            id,
            title,
            startAt: start.date.getTime(),
            endAt: end
              ? Math.max(start.date.getTime(), end.date.getTime() - (end.allDay ? 1 : 0))
              : start.allDay
                ? new Date(start.date.getFullYear(), start.date.getMonth(), start.date.getDate() + 1).getTime() - 1
                : null,
            allDay: start.allDay,
          });
        }
      }
      current = null;
      if (events.length >= Math.max(1, Math.min(MAX_EVENTS, maxEvents))) break;
      continue;
    }
    if (current) current.push(line);
  }

  return events.sort((a, b) => a.startAt - b.startAt);
}

export function readCalendarEvents(): ImportedCalendarEvent[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ImportedCalendarEvent =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as ImportedCalendarEvent).id === "string" &&
      typeof (item as ImportedCalendarEvent).title === "string" &&
      typeof (item as ImportedCalendarEvent).startAt === "number" &&
      ((item as ImportedCalendarEvent).endAt === null || typeof (item as ImportedCalendarEvent).endAt === "number") &&
      typeof (item as ImportedCalendarEvent).allDay === "boolean",
    ).slice(0, MAX_EVENTS);
  } catch {
    return [];
  }
}

export function writeCalendarEvents(events: ImportedCalendarEvent[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(0, MAX_EVENTS)));
  } catch {
    // Storage can be unavailable in restricted preview windows.
  }
}

export function getUpcomingCalendarEvents(
  events: ImportedCalendarEvent[],
  now = Date.now(),
  limit = 3,
): ImportedCalendarEvent[] {
  return events
    .filter((event) => (event.endAt ?? event.startAt) >= now)
    .sort((a, b) => a.startAt - b.startAt)
    .slice(0, Math.max(0, limit));
}
