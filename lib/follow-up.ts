// A follow-up is a local calendar day. UTC conversion would shift it for
// students checking their list late at night or in a different time zone.
export function localDay(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function fold(line: string) {
  const encoder = new TextEncoder();
  let output = "";
  let length = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) {
      output += "\r\n ";
      length = 1;
    }
    length += bytes;
    output += char;
  }
  return output;
}

export function calendarEvent(id: string, title: string, day: string, now = new Date()) {
  if (!isDay(day)) throw new RangeError("Invalid calendar day");
  const job = encodeURIComponent(id);
  const summary = title.replace(/[\r\n]+/g, " ").replace(/[\\;,]/g, "\\$&");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Timley//Job Tracker//EN",
    "BEGIN:VEVENT",
    "UID:" + job + "-" + day + "@timley.dev",
    "DTSTAMP:" + now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z"),
    "DTSTART;VALUE=DATE:" + day.replaceAll("-", ""),
    "SUMMARY:Follow up on " + summary,
    "URL:https://timley.dev/" + (id.startsWith("local_") ? "saved#listing-" : "jobs/") + job,
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
