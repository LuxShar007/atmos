import { describe, expect, it } from "vitest";
import { getUpcomingCalendarEvents, parseCalendarIcs } from "@/lib/calendarStore";

describe("calendar ICS import", () => {
  it("parses timed UTC events and unescapes their summaries", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:design-review@example.com",
      "DTSTART:20261207T103000Z",
      "DTEND:20261207T110000Z",
      "SUMMARY:Design\\, review\\nwith team",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const events = parseCalendarIcs(source);
    expect(events).toHaveLength(1);
    expect(events[0]?.title).toBe("Design, review with team");
    expect(events[0]?.allDay).toBe(false);
    expect(events[0]?.endAt).toBeGreaterThan(events[0]!.startAt);
  });

  it("parses all-day dates and folded summary lines", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:launch-day",
      "DTSTART;VALUE=DATE:20261208",
      "SUMMARY:Atmos launch",
      "  planning day",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const events = parseCalendarIcs(source);
    expect(events[0]?.title).toBe("Atmos launch planning day");
    expect(events[0]?.allDay).toBe(true);
    expect(new Date(events[0]!.startAt).getHours()).toBe(0);
  });

  it("does not include cancelled entries and limits the imported event count", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:cancelled",
      "DTSTART:20261207T103000Z",
      "SUMMARY:Cancelled",
      "STATUS:CANCELLED",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:kept",
      "DTSTART:20261208T103000Z",
      "SUMMARY:Kept",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const events = parseCalendarIcs(source, 1);
    expect(events).toHaveLength(1);
    expect(events[0]?.title).toBe("Kept");
  });

  it("expands weekly recurring events and respects BYDAY and COUNT", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:weekly-class",
      "DTSTART:20261206T090000Z",
      "DTEND:20261206T100000Z",
      "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5",
      "SUMMARY:Weekly class",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const referenceNow = Date.UTC(2026, 11, 6, 0, 0, 0);
    const events = parseCalendarIcs(source, 20, referenceNow);
    const dates = events.map((event) => new Date(event.startAt).toISOString());
    expect(dates).toEqual([
      "2026-12-06T09:00:00.000Z",
      "2026-12-07T09:00:00.000Z",
      "2026-12-09T09:00:00.000Z",
      "2026-12-14T09:00:00.000Z",
      "2026-12-16T09:00:00.000Z",
    ]);
    expect(events.every((event) => event.endAt === event.startAt + 60 * 60 * 1000)).toBe(true);
  });

  it("expands interval rules and excludes EXDATE dates", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:alternate-days",
      "DTSTART;VALUE=DATE:20261206",
      "RRULE:FREQ=DAILY;INTERVAL=2;COUNT=4",
      "EXDATE;VALUE=DATE:20261208",
      "SUMMARY:Alternate days",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const referenceNow = new Date(2026, 11, 6).getTime();
    const events = parseCalendarIcs(source, 20, referenceNow);
    const days = events.map((event) => new Date(event.startAt).getDate());
    expect(days).toEqual([6, 10, 12]);
  });

  it("supports negative BYMONTHDAY values for daily last-day recurrence", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:month-end",
      "DTSTART;VALUE=DATE:20261231",
      "RRULE:FREQ=DAILY;BYMONTHDAY=-1",
      "SUMMARY:Month end",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const referenceNow = new Date(2026, 11, 31).getTime();
    const events = parseCalendarIcs(source, 20, referenceNow);
    const dates = events.map((event) => {
      const date = new Date(event.startAt);
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    });
    expect(dates).toEqual([
      [2026, 12, 31],
      [2027, 1, 31],
      [2027, 2, 28],
    ]);
  });

  it("supports negative BYMONTHDAY offsets beyond the final day", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:month-penultimate",
      "DTSTART;VALUE=DATE:20261230",
      "RRULE:FREQ=DAILY;BYMONTHDAY=-2",
      "SUMMARY:Penultimate day",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const referenceNow = new Date(2026, 11, 30).getTime();
    const events = parseCalendarIcs(source, 20, referenceNow);
    const dates = events.map((event) => {
      const date = new Date(event.startAt);
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    });
    expect(dates).toEqual([
      [2026, 12, 30],
      [2027, 1, 30],
      [2027, 2, 27],
    ]);
  });

  it("honours UNTIL and expands the final occurrence", () => {
    const source = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:daily-standup",
      "DTSTART:20261206T090000Z",
      "RRULE:FREQ=DAILY;UNTIL=20261208T090000Z",
      "SUMMARY:Standup",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const events = parseCalendarIcs(source, 20, Date.UTC(2026, 11, 6));
    expect(events.map((event) => new Date(event.startAt).getUTCDate())).toEqual([6, 7, 8]);
  });

  it("returns upcoming and currently active events in chronological order", () => {
    const events = [
      { id: "past", title: "Past", startAt: 10, endAt: 20, allDay: false },
      { id: "active", title: "Active", startAt: 30, endAt: 120, allDay: false },
      { id: "future", title: "Future", startAt: 130, endAt: null, allDay: true },
    ];

    expect(getUpcomingCalendarEvents(events, 60, 5).map((event) => event.id)).toEqual([
      "active",
      "future",
    ]);
  });

  it("rejects files larger than the import limit", () => {
    expect(() => parseCalendarIcs("x".repeat(1_000_001))).toThrow(/1 MB or smaller/);
  });
});
