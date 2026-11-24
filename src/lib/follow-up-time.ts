export const WORKSPACE_TIMEZONE = "Africa/Addis_Ababa";
export const WORKSPACE_UTC_OFFSET = "+03:00";

export function todayInWorkspace(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: WORKSPACE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export function addDaysToYmd(ymd: string, days: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + days));
  return date.toISOString().slice(0, 10);
}

export function normalizeDueTime(dueTime?: string | null): string | null {
  if (!dueTime) return null;
  const trimmed = dueTime.trim();
  if (!trimmed) return null;
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  return `${match[1]}:${match[2]}:00`;
}

export function computeDueAt(dueDate: string, dueTime?: string | null): Date {
  const normalizedTime = normalizeDueTime(dueTime) ?? "18:00:00";
  return new Date(`${dueDate}T${normalizedTime}${WORKSPACE_UTC_OFFSET}`);
}

export function formatDueTimeLabel(dueTime: string | null): string | null {
  if (!dueTime) return null;
  const [hourStr, minuteStr] = dueTime.split(":");
  const hour = Number(hourStr);
  const minute = Number(minuteStr ?? 0);
  if (Number.isNaN(hour)) return null;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function formatDueBadge(dueDate: string, dueTime: string | null, today = todayInWorkspace()): { label: string; tone: "destructive" | "warning" | "primary" | "muted"; isOverdue: boolean; isToday: boolean } {
  const timeLabel = formatDueTimeLabel(dueTime);
  if (dueDate < today) {
    const diffDays = Math.max(1, Math.round((new Date(`${today}T00:00:00Z`).getTime() - new Date(`${dueDate}T00:00:00Z`).getTime()) / 86_400_000));
    return {
      label: `${diffDays}d overdue`,
      tone: "destructive",
      isOverdue: true,
      isToday: false,
    };
  }
  if (dueDate === today) {
    return {
      label: timeLabel ? `Today · ${timeLabel}` : "Due today",
      tone: "warning",
      isOverdue: false,
      isToday: true,
    };
  }
  const tomorrow = addDaysToYmd(today, 1);
  if (dueDate === tomorrow) {
    return {
      label: timeLabel ? `Tomorrow · ${timeLabel}` : "Tomorrow",
      tone: "primary",
      isOverdue: false,
      isToday: false,
    };
  }
  const formattedDate = new Date(`${dueDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return {
    label: timeLabel ? `${formattedDate} · ${timeLabel}` : formattedDate,
    tone: "muted",
    isOverdue: false,
    isToday: false,
  };
}

export function buildFollowUpIcs(input: {
  id: number;
  clientName: string;
  businessName: string;
  phone: string;
  type: string;
  dueAt: string;
  note: string | null;
}): string {
  const start = new Date(input.dueAt);
  const end = new Date(start.getTime() + 30 * 60_000);
  const toIcsStamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const escape = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

  const summary = escape(`${input.type}: ${input.clientName}${input.businessName && input.businessName !== "—" ? ` (${input.businessName})` : ""}`);
  const description = escape(`Phone: ${input.phone}${input.note ? `\nNotes: ${input.note}` : ""}`);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bekur Sales//Follow-Up Module//EN",
    "BEGIN:VEVENT",
    `UID:bekur-followup-${input.id}@bekur.local`,
    `DTSTAMP:${toIcsStamp(new Date())}`,
    `DTSTART:${toIcsStamp(start)}`,
    `DTEND:${toIcsStamp(end)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

