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
