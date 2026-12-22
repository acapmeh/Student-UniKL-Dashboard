import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const ICS_DOMAIN = "unikl-hub.vercel.app";
const MYT_OFFSET_MINUTES = 8 * 60;

interface DbCalendarEvent {
  id: string;
  title: string;
  type: string;
  date: string;
  all_day: boolean;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  notes: string | null;
  updated_at: string | null;
}

interface DbTask {
  id: string;
  title: string;
  course_code: string;
  course_name: string | null;
  type: string;
  due_date: string;
  due_time: string | null;
  weightage: number | null;
  status: string;
  submission_link: string | null;
  notes: string | null;
  updated_at: string | null;
}

interface DbExam {
  id: string;
  course_code: string;
  course_name: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  seat_number: string | null;
  updated_at: string | null;
}

interface DbAcademicPhase {
  id: string;
  session_id: string;
  session_title: string;
  session_code: string;
  session_short_label: string;
  activity: string;
  kind: string;
  start_date: string;
  end_date: string;
  duration_label: string;
  updated_at: string | null;
}

interface NormalizedPayload {
  uid: string;
  summary: string;
  description: string;
  location: string;
  allDay: boolean;
  startStamp: string;
  endStamp: string;
  updatedAt?: string | null;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function getUtf8ByteLength(str: string): number {
  let bytes = 0;
  for (const ch of str) {
    const code = ch.codePointAt(0) ?? 0;
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code <= 0xffff) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

function foldIcsLine(line: string): string {
  if (getUtf8ByteLength(line) <= 75) return line;
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const ch of line) {
    const chBytes = getUtf8ByteLength(ch);
    if (currentBytes + chBytes > 75 && current.length > 0) {
      chunks.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks.join("\r\n");
}

function parseTimeToMinutes(time24?: string | null): number | null {
  if (!time24 || typeof time24 !== "string") return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function parseDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || "").trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDateYMD(year: number, month: number, day: number): string {
  return `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;
}

function nextDateYMD(dateStr: string): string | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  return formatDateYMD(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate()
  );
}

function formatUtcStampFromMs(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const sec = String(d.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${day}T${h}${min}${sec}Z`;
}

function mytToUtcMs(dateStr: string, minutesFromMidnight: number): number | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const utcMidnightMs = Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0);
  return utcMidnightMs + (minutesFromMidnight - MYT_OFFSET_MINUTES) * 60 * 1000;
}

function resolveDtStamp(iso?: string | null): string {
  if (iso) {
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) return formatUtcStampFromMs(parsed);
  }
  return formatUtcStampFromMs(Date.now());
}

function sanitizeUidToken(id: string): string {
  return String(id || "item").replace(/[^a-zA-Z0-9._-]/g, "-");
}

function serializePayload(payload: NormalizedPayload): string[] {
  const dtstamp = resolveDtStamp(payload.updatedAt);
  const lines: string[] = [
    "BEGIN:VEVENT",
    `UID:${payload.uid}`,
    `DTSTAMP:${dtstamp}`,
  ];

  if (payload.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${payload.startStamp}`);
    lines.push(`DTEND;VALUE=DATE:${payload.endStamp}`);
  } else {
    lines.push(`DTSTART:${payload.startStamp}`);
    lines.push(`DTEND:${payload.endStamp}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(payload.summary)}`);
  if (payload.location) lines.push(`LOCATION:${escapeIcsText(payload.location)}`);
  if (payload.description) lines.push(`DESCRIPTION:${escapeIcsText(payload.description)}`);

  const alarmDesc = escapeIcsText(`Reminder: ${payload.summary}`);
  lines.push(
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${alarmDesc}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${alarmDesc}`,
    payload.allDay ? "TRIGGER:PT8H" : "TRIGGER:-PT1H",
    "END:VALARM"
  );
  lines.push("END:VEVENT");

  return lines.map(foldIcsLine);
}

function normalizeEvent(ev: DbCalendarEvent): NormalizedPayload | null {
  const parts = parseDateParts(ev.date);
  if (!parts) return null;

  const startMin = parseTimeToMinutes(ev.start_time);
  const endMin = parseTimeToMinutes(ev.end_time);
  const isTimed = !ev.all_day && startMin !== null;

  let allDay = true;
  let startStamp = formatDateYMD(parts.year, parts.month, parts.day);
  let endStamp = nextDateYMD(ev.date) || startStamp;

  if (isTimed && startMin !== null) {
    const effectiveEndMin =
      endMin !== null && endMin > startMin ? endMin : Math.min(23 * 60 + 59, startMin + 60);
    const startUtc = mytToUtcMs(ev.date, startMin);
    const endUtc = mytToUtcMs(ev.date, effectiveEndMin);
    if (startUtc !== null && endUtc !== null) {
      allDay = false;
      startStamp = formatUtcStampFromMs(startUtc);
      endStamp = formatUtcStampFromMs(endUtc);
    }
  }

  const desc = [ev.type, ev.notes?.trim() || ""].filter(Boolean).join("\n");
  return {
    uid: `unikl-event-${sanitizeUidToken(ev.id)}@${ICS_DOMAIN}`,
    summary: ev.title?.trim() || "Campus Event",
    description: desc,
    location: ev.location?.trim() || "",
    allDay,
    startStamp,
    endStamp,
    updatedAt: ev.updated_at,
  };
}

function normalizeTask(task: DbTask): NormalizedPayload | null {
  const parts = parseDateParts(task.due_date);
  if (!parts) return null;

  const dueMin = parseTimeToMinutes(task.due_time);
  let allDay = true;
  let startStamp = formatDateYMD(parts.year, parts.month, parts.day);
  let endStamp = nextDateYMD(task.due_date) || startStamp;

  if (dueMin !== null) {
    const startMin = Math.max(0, dueMin - 60);
    const startUtc = mytToUtcMs(task.due_date, startMin);
    const endUtc = mytToUtcMs(task.due_date, dueMin);
    if (startUtc !== null && endUtc !== null) {
      allDay = false;
      startStamp = formatUtcStampFromMs(startUtc);
      endStamp = formatUtcStampFromMs(endUtc);
    }
  }

  const summary = task.course_code?.trim()
    ? `[${task.type}] ${task.course_code.trim()} · ${task.title.trim()}`
    : `[${task.type}] ${task.title.trim()}`;

  const descParts: string[] = [];
  if (task.course_name?.trim()) descParts.push(task.course_name.trim());
  if (typeof task.weightage === "number") descParts.push(`Weightage: ${task.weightage}%`);
  if (task.submission_link?.trim()) descParts.push(`Submission: ${task.submission_link.trim()}`);
  if (task.notes?.trim()) descParts.push(task.notes.trim());

  return {
    uid: `unikl-task-${sanitizeUidToken(task.id)}@${ICS_DOMAIN}`,
    summary,
    description: descParts.join("\n"),
    location: "",
    allDay,
    startStamp,
    endStamp,
    updatedAt: task.updated_at,
  };
}

function normalizeExam(exam: DbExam): NormalizedPayload | null {
  const parts = parseDateParts(exam.exam_date);
  if (!parts) return null;

  const startMin = parseTimeToMinutes(exam.start_time);
  const endMin = parseTimeToMinutes(exam.end_time);
  let allDay = true;
  let startStamp = formatDateYMD(parts.year, parts.month, parts.day);
  let endStamp = nextDateYMD(exam.exam_date) || startStamp;

  if (startMin !== null) {
    const effectiveEndMin =
      endMin !== null && endMin > startMin ? endMin : Math.min(23 * 60 + 59, startMin + 120);
    const startUtc = mytToUtcMs(exam.exam_date, startMin);
    const endUtc = mytToUtcMs(exam.exam_date, effectiveEndMin);
    if (startUtc !== null && endUtc !== null) {
      allDay = false;
      startStamp = formatUtcStampFromMs(startUtc);
      endStamp = formatUtcStampFromMs(endUtc);
    }
  }

  const venue = exam.venue?.trim() || "";
  const seat = exam.seat_number?.trim() || "";
  const location = venue ? (seat ? `${venue} (Seat ${seat})` : venue) : seat ? `Seat ${seat}` : "";

  return {
    uid: `unikl-exam-${sanitizeUidToken(exam.id)}@${ICS_DOMAIN}`,
    summary: `[Exam] ${exam.course_code.trim()} · ${exam.course_name.trim()}`,
    description: location ? `Exam Venue: ${location}` : "University Examination",
    location,
    allDay,
    startStamp,
    endStamp,
    updatedAt: exam.updated_at,
  };
}

function normalizeAcademicPhase(phase: DbAcademicPhase): NormalizedPayload | null {
  const startParts = parseDateParts(phase.start_date);
  const endParts = parseDateParts(phase.end_date);
  if (!startParts || !endParts) return null;

  return {
    uid: `unikl-acad-${sanitizeUidToken(phase.id)}@${ICS_DOMAIN}`,
    summary: `[UniKL ${phase.session_short_label}] ${phase.activity}`,
    description: `Academic Calendar ${phase.session_code} (${phase.duration_label})`,
    location: "Universiti Kuala Lumpur (UniKL)",
    allDay: true,
    startStamp: formatDateYMD(startParts.year, startParts.month, startParts.day),
    endStamp: nextDateYMD(phase.end_date) || formatDateYMD(endParts.year, endParts.month, endParts.day),
    updatedAt: phase.updated_at,
  };
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const token = (url.searchParams.get("token") || "").trim();
  if (!/^[a-f0-9]{32,64}$/i.test(token)) {
    return new Response("Missing or invalid calendar token", {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response("Server configuration error", {
      status: 500,
      headers: CORS_HEADERS,
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("id")
    .eq("calendar_feed_token", token)
    .maybeSingle();

  if (profileErr) {
    return new Response("Database lookup failed", {
      status: 500,
      headers: CORS_HEADERS,
    });
  }
  if (!profile) {
    return new Response("Calendar feed not found", {
      status: 404,
      headers: CORS_HEADERS,
    });
  }

  const userId = profile.id as string;

  const [eventsRes, tasksRes, examsRes, academicRes] = await Promise.all([
    admin
      .from("calendar_events")
      .select("id,title,type,date,all_day,start_time,end_time,location,notes,updated_at")
      .eq("user_id", userId),
    admin
      .from("tasks")
      .select("id,title,course_code,course_name,type,due_date,due_time,weightage,status,submission_link,notes,updated_at")
      .eq("user_id", userId)
      .neq("status", "Submitted"),
    admin
      .from("exams")
      .select("id,course_code,course_name,exam_date,start_time,end_time,venue,seat_number,updated_at")
      .eq("user_id", userId),
    admin
      .from("academic_calendar_phases")
      .select("id,session_id,session_title,session_code,session_short_label,activity,kind,start_date,end_date,duration_label,updated_at")
      .order("sort_order", { ascending: true }),
  ]);

  const globalAcademicRows = (academicRes.data as DbAcademicPhase[] | null) || [];
  const globalAcadEventIds = new Set(globalAcademicRows.map((p) => `acad-${p.id}`));

  const vEventLines: string[] = [];
  for (const row of globalAcademicRows) {
    const normalized = normalizeAcademicPhase(row);
    if (normalized) vEventLines.push(...serializePayload(normalized));
  }
  for (const row of (eventsRes.data as DbCalendarEvent[] | null) || []) {
    if (globalAcadEventIds.has(row.id)) continue;
    const normalized = normalizeEvent(row);
    if (normalized) vEventLines.push(...serializePayload(normalized));
  }
  for (const row of (tasksRes.data as DbTask[] | null) || []) {
    const normalized = normalizeTask(row);
    if (normalized) vEventLines.push(...serializePayload(normalized));
  }
  for (const row of (examsRes.data as DbExam[] | null) || []) {
    const normalized = normalizeExam(row);
    if (normalized) vEventLines.push(...serializePayload(normalized));
  }

  const headerLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//UniKL Student Dashboard//UniKL Hub//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:UniKL Hub",
    "X-WR-TIMEZONE:Asia/Kuala_Lumpur",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ].map(foldIcsLine);

  const body = `${[...headerLines, ...vEventLines, "END:VCALENDAR"].join("\r\n")}\r\n`;

  return new Response(req.method === "HEAD" ? null : body, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="unikl-hub-calendar.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
});
