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
const MAX_RECURRENCE_SCAN_DAYS = 20_000;
const RECURRENCE_HORIZON_DAYS = 366;

interface IcsProperty {
  header: string;
  value: string;
}

interface IcsDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  allDay: boolean;
}

interface RecurrenceRule {
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number | null;
  until: number | null;
  byDay: Array<{ weekday: number; ordinal: number | null }>;
  byMonthDay: number[];
  byMonth: number[];
  weekStart: number;
}

const WEEKDAYS: Record<string, number> = {
  SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6,
};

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

function properties(lines: string[], name: string): IcsProperty[] {
  const prefix = name.toUpperCase();
  const matches: IcsProperty[] = [];
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const header = line.slice(0, colon);
    if (header.split(";")[0]?.toUpperCase() === prefix) {
      matches.push({ header, value: line.slice(colon + 1).trim() });
    }
  }
  return matches;
}

function property(lines: string[], name: string): IcsProperty | null {
  return properties(lines, name)[0] ?? null;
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

function parseDateParts(rawValue: string): IcsDateParts | null {
  const value = rawValue.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    if (![year, month, day].every(Number.isFinite)) return null;
    return { year, month, day, hour: 0, minute: 0, second: 0, allDay: true };
  }

  const dateTime = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(value);
  if (!dateTime) return null;
  const [, y, m, d, hh, mm, ss] = dateTime;
  const numbers = [y, m, d, hh, mm, ss].map(Number);
  const [year, month, day, hour, minute, second] = numbers;
  if (![year, month, day, hour, minute, second].every(Number.isFinite)) return null;
  return { year: year ?? 0, month: month ?? 1, day: day ?? 1, hour: hour ?? 0, minute: minute ?? 0, second: second ?? 0, allDay: false };
}

function makeDate(parts: IcsDateParts, header: string, utc: boolean): Date {
  if (parts.allDay) return new Date(parts.year, parts.month - 1, parts.day);
  if (utc) return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second));
  const tzid = /(?:^|;)TZID=([^;:]+)/i.exec(header)?.[1]?.replace(/^"(.*)"$/, "$1");
  if (tzid) return zonedDate(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second, tzid);
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function parseIcsDate(header: string, rawValue: string): { date: Date; allDay: boolean } | null {
  const parts = parseDateParts(rawValue);
  if (!parts) return null;
  const utc = !parts.allDay && /Z$/i.test(rawValue.trim());
  try {
    return { date: makeDate(parts, header, utc), allDay: parts.allDay };
  } catch {
    return null;
  }
}

function pseudoDay(parts: IcsDateParts): number {
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000);
}

function weekdayOf(parts: IcsDateParts): number {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

function parseRecurrenceRule(raw: string, startHeader: string): RecurrenceRule | null {
  const values = new Map<string, string>();
  for (const part of raw.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    values.set(part.slice(0, separator).toUpperCase(), part.slice(separator + 1).toUpperCase());
  }
  const frequency = values.get("FREQ");
  if (frequency !== "DAILY" && frequency !== "WEEKLY" && frequency !== "MONTHLY" && frequency !== "YEARLY") return null;

  const intervalValue = Number(values.get("INTERVAL") ?? "1");
  const countValue = values.has("COUNT") ? Number(values.get("COUNT")) : null;
  if (!Number.isFinite(intervalValue) || intervalValue < 1 || !Number.isInteger(intervalValue)) return null;
  if (countValue !== null && (!Number.isInteger(countValue) || countValue < 1)) return null;

  const untilRaw = values.get("UNTIL");
  const untilParsed = untilRaw ? parseIcsDate(startHeader, untilRaw) : null;
  const byDay: RecurrenceRule["byDay"] = [];
  for (const token of (values.get("BYDAY") ?? "").split(",").filter(Boolean)) {
    const match = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(token);
    if (!match) continue;
    const weekdayCode = match[2] ?? "";
    const weekday = WEEKDAYS[weekdayCode];
    if (weekday === undefined) continue;
    byDay.push({ weekday, ordinal: match[1] ? Number(match[1]) : null });
  }
  const numberList = (key: string, min: number, max: number) =>
    (values.get(key) ?? "").split(",").filter(Boolean).map(Number)
      .filter((value) => Number.isInteger(value) && value >= min && value <= max);
  const weekStartCode = values.get("WKST") ?? "MO";

  return {
    frequency,
    interval: intervalValue,
    count: countValue,
    until: untilParsed?.date.getTime() ?? null,
    byDay,
    byMonthDay: numberList("BYMONTHDAY", -31, 31).filter((value) => value !== 0),
    byMonth: numberList("BYMONTH", 1, 12),
    weekStart: WEEKDAYS[weekStartCode] ?? 1,
  };
}

function ordinalWeekdayMatches(parts: IcsDateParts, weekday: number, ordinal: number): boolean {
  if (weekdayOf(parts) !== weekday) return false;
  const lastDay = new Date(Date.UTC(parts.year, parts.month, 0)).getUTCDate();
  if (ordinal > 0) return Math.floor((parts.day - 1) / 7) + 1 === ordinal;
  return -(Math.floor((lastDay - parts.day) / 7) + 1) === ordinal;
}

function matchesRecurrence(
  candidate: IcsDateParts,
  start: IcsDateParts,
  rule: RecurrenceRule,
): boolean {
  const dayDifference = pseudoDay(candidate) - pseudoDay(start);
  const monthDifference = (candidate.year - start.year) * 12 + candidate.month - start.month;
  const yearDifference = candidate.year - start.year;
  const candidateWeekday = weekdayOf(candidate);
  const startWeekday = weekdayOf(start);

  if (rule.frequency === "DAILY" && dayDifference % rule.interval !== 0) return false;
  if (rule.frequency === "WEEKLY") {
    const startOffset = (startWeekday - rule.weekStart + 7) % 7;
    const candidateOffset = (candidateWeekday - rule.weekStart + 7) % 7;
    const startWeek = pseudoDay(start) - startOffset;
    const candidateWeek = pseudoDay(candidate) - candidateOffset;
    const weeks = Math.floor((candidateWeek - startWeek) / 7);
    if (weeks < 0 || weeks % rule.interval !== 0) return false;
    const allowedDays = rule.byDay.length > 0
      ? rule.byDay.map((item) => item.weekday)
      : [startWeekday];
    if (!allowedDays.includes(candidateWeekday)) return false;
  }
  if (rule.frequency === "MONTHLY" && (monthDifference < 0 || monthDifference % rule.interval !== 0)) return false;
  if (rule.frequency === "YEARLY" && (yearDifference < 0 || yearDifference % rule.interval !== 0)) return false;

  if (rule.frequency === "DAILY" && yearDifference < 0) return false;
  if (rule.frequency === "DAILY" && rule.byMonth.length > 0 && !rule.byMonth.includes(candidate.month)) return false;

  if (rule.frequency === "MONTHLY" || rule.frequency === "YEARLY") {
    if (rule.frequency === "YEARLY" && rule.byMonth.length > 0 && !rule.byMonth.includes(candidate.month)) return false;
    if (rule.frequency === "YEARLY" && rule.byMonth.length === 0 && candidate.month !== start.month) return false;
    if (rule.frequency === "MONTHLY" && rule.byMonth.length > 0 && !rule.byMonth.includes(candidate.month)) return false;

    if (rule.byMonthDay.length > 0) {
      const lastDay = new Date(Date.UTC(candidate.year, candidate.month, 0)).getUTCDate();
      const allowed = rule.byMonthDay.map((value) => value > 0 ? value : lastDay + value + 1);
      if (!allowed.includes(candidate.day)) return false;
    } else if (rule.byDay.length > 0) {
      if (!rule.byDay.some((item) => item.ordinal === null
        ? weekdayOf(candidate) === item.weekday
        : ordinalWeekdayMatches(candidate, item.weekday, item.ordinal))) return false;
    } else if (candidate.day !== start.day) {
      return false;
    }
  }

  if (rule.frequency === "DAILY" && rule.byDay.length > 0 &&
      !rule.byDay.some((item) => item.weekday === candidateWeekday)) return false;
  if (rule.frequency === "DAILY" && rule.byMonthDay.length > 0) {
    const lastDay = new Date(Date.UTC(candidate.year, candidate.month, 0)).getUTCDate();
    const allowed = rule.byMonthDay.map((value) => value > 0 ? value : lastDay + value + 1);
    if (!allowed.includes(candidate.day)) return false;
  }
  return true;
}

function splitEventBlocks(lines: string[]): string[][] {
  const blocks: string[][] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = [];
      continue;
    }
    if (upper === "END:VEVENT" && current) {
      blocks.push(current);
      current = null;
      continue;
    }
    if (current) current.push(line);
  }
  return blocks;
}

function makeImportedEvents(block: string[], referenceNow: number, maxEvents: number): ImportedCalendarEvent[] {
  const startProperty = property(block, "DTSTART");
  const titleProperty = property(block, "SUMMARY");
  if (!startProperty || property(block, "STATUS")?.value.toUpperCase() === "CANCELLED") return [];

  const startParts = parseDateParts(startProperty.value);
  const start = parseIcsDate(startProperty.header, startProperty.value);
  if (!start || !startParts) return [];
  const endProperty = property(block, "DTEND");
  const end = endProperty ? parseIcsDate(endProperty.header, endProperty.value) : null;
  const title = unescapeText(titleProperty?.value ?? "") || "Untitled event";
  const uid = property(block, "UID")?.value.trim() || (String(start.date.getTime()) + "-" + title);
  const safeId = uid.replace(/[^\w.@+-]/g, "_").slice(0, 150);
  const allDaySpan = start.allDay && end?.allDay
    ? Math.max(1, Math.round((end.date.getTime() - start.date.getTime()) / 86_400_000))
    : 1;
  const durationMs = end && !start.allDay
    ? Math.max(0, end.date.getTime() - start.date.getTime())
    : 0;
  const exdates = new Set<number>();
  for (const exdate of properties(block, "EXDATE")) {
    for (const raw of exdate.value.split(",")) {
      const parsed = parseIcsDate(exdate.header, raw);
      if (parsed) exdates.add(parsed.date.getTime());
    }
  }

  const single = (date: Date, recurringIndex: number): ImportedCalendarEvent => {
    const occurrenceEnd = start.allDay
      ? new Date(date.getFullYear(), date.getMonth(), date.getDate() + allDaySpan).getTime() - 1
      : end ? date.getTime() + durationMs : null;
    return {
      id: recurringIndex === 0 ? safeId : (safeId + "_" + date.getTime()).slice(0, 180),
      title,
      startAt: date.getTime(),
      endAt: occurrenceEnd,
      allDay: start.allDay,
    };
  };

  const ruleProperty = property(block, "RRULE");
  if (!ruleProperty) return [single(start.date, 0)];
  const rule = parseRecurrenceRule(ruleProperty.value, startProperty.header);
  if (!rule) return [single(start.date, 0)];

  const until = rule.until ?? Number.POSITIVE_INFINITY;
  const startDay = pseudoDay(startParts);
  const todayParts: IcsDateParts = {
    year: new Date(referenceNow).getFullYear(),
    month: new Date(referenceNow).getMonth() + 1,
    day: new Date(referenceNow).getDate(),
    hour: 0, minute: 0, second: 0, allDay: start.allDay,
  };
  const minVisibleDay = Math.max(startDay, pseudoDay(todayParts) - 30);
  const horizonDay = pseudoDay({
    year: new Date(referenceNow).getFullYear(),
    month: new Date(referenceNow).getMonth() + 1,
    day: new Date(referenceNow).getDate() + RECURRENCE_HORIZON_DAYS,
    hour: 0, minute: 0, second: 0, allDay: start.allDay,
  });
  const result: ImportedCalendarEvent[] = [];
  let occurrenceCount = 0;
  let scanDays = 0;
  let recurringIndex = 0;

  for (let day = startDay; day <= horizonDay && scanDays < MAX_RECURRENCE_SCAN_DAYS; day += 1) {
    scanDays += 1;
    const calendarDate = new Date(day * 86_400_000);
    const candidateParts: IcsDateParts = {
      ...startParts,
      year: calendarDate.getUTCFullYear(),
      month: calendarDate.getUTCMonth() + 1,
      day: calendarDate.getUTCDate(),
    };
    const isStart = day === startDay;
    if (!isStart && !matchesRecurrence(candidateParts, startParts, rule)) continue;

    const candidateDate = makeDate(candidateParts, startProperty.header, /Z$/i.test(startProperty.value));
    if (candidateDate.getTime() > until) break;
    if (rule.count !== null && occurrenceCount >= rule.count) break;
    occurrenceCount += 1;
    if (exdates.has(candidateDate.getTime())) {
      recurringIndex += 1;
      continue;
    }
    if (day >= minVisibleDay) {
      result.push(single(candidateDate, recurringIndex));
      if (result.length >= maxEvents) break;
    }
    recurringIndex += 1;
  }
  return result;
}

export function parseCalendarIcs(
  source: string,
  maxEvents = MAX_EVENTS,
  referenceNow = Date.now(),
): ImportedCalendarEvent[] {
  if (new TextEncoder().encode(source).byteLength > MAX_FILE_BYTES) {
    throw new Error("Calendar files must be 1 MB or smaller.");
  }

  const lines = unfoldLines(source);
  const blocks = splitEventBlocks(lines);
  const events: ImportedCalendarEvent[] = [];
  const limit = Math.max(1, Math.min(MAX_EVENTS, maxEvents));
  for (const block of blocks) {
    const remaining = limit - events.length;
    if (remaining <= 0) break;
    events.push(...makeImportedEvents(block, referenceNow, remaining));
  }
  return events.sort((a, b) => a.startAt - b.startAt).slice(0, limit);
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
