import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

declare const EdgeRuntime:
  | { waitUntil?: (promise: Promise<unknown>) => void }
  | undefined;

const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;
const VAPID_SUBJECT = "https://unikl-hub.vercel.app";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-push-cron-secret",
};

interface PushSubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  notifications_enabled: boolean;
  class_reminders: boolean;
  task_reminders: boolean;
  event_reminders: boolean;
}

interface PomodoroScheduleRow {
  user_id: string;
  phase: "study" | "break";
  status: string;
  phase_ends_at: string;
  study_minutes: number;
  break_minutes: number;
  notified_for_end_at: string | null;
}

interface DbClassRow {
  id: string;
  user_id: string;
  code: string;
  subject: string;
  room: string | null;
  is_online: boolean | null;
  day: number;
  start_time: string;
  end_time: string;
}

interface DbTaskRow {
  id: string;
  user_id: string;
  title: string;
  course_code: string;
  type: string;
  due_date: string;
  due_time: string | null;
  status: string;
}

interface DbEventRow {
  id: string;
  user_id: string;
  title: string;
  type: string;
  date: string;
  all_day: boolean;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
}

interface PushMessage {
  dedupeKey: string;
  title: string;
  body: string;
  route: string;
  tag: string;
  silent?: boolean;
  requireInteraction?: boolean;
  renotify?: boolean;
  vibrate?: number[];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function parseTimeToMinutes(time24?: string | null): number | null {
  if (!time24 || typeof time24 !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const mins = parseInt(m[2], 10);
  if (h < 0 || h > 23 || mins < 0 || mins > 59) return null;
  return h * 60 + mins;
}

function formatTime12h(time24?: string | null): string {
  const mins = parseTimeToMinutes(time24);
  if (mins === null) return time24 || "";
  const h24 = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${period}`;
}

function parseYmdParts(dateStr?: string | null): { y: number; m: number; d: number } | null {
  if (!dateStr || typeof dateStr !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const y = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const d = parseInt(match[3], 10);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function getMytClock(nowMs: number) {
  const myt = new Date(nowMs + MYT_OFFSET_MS);
  const year = myt.getUTCFullYear();
  const month = myt.getUTCMonth() + 1;
  const day = myt.getUTCDate();
  const hours = myt.getUTCHours();
  const minutes = myt.getUTCMinutes();
  const seconds = myt.getUTCSeconds();
  const jsDay = myt.getUTCDay();
  const mondayBasedDay = jsDay === 0 ? 6 : jsDay - 1;
  const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const todayUtcMs = Date.UTC(year, month - 1, day);
  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    mondayBasedDay,
    dateKey,
    todayUtcMs,
    nowMinutes: hours * 60 + minutes,
    nowSeconds: hours * 3600 + minutes * 60 + seconds,
  };
}

function buildDueClassMessages(
  classes: DbClassRow[],
  clock: ReturnType<typeof getMytClock>
): PushMessage[] {
  if (clock.mondayBasedDay > 4) return [];
  const out: PushMessage[] = [];

  for (const entry of classes) {
    if (entry.day !== clock.mondayBasedDay) continue;
    const startMin = parseTimeToMinutes(entry.start_time);
    if (startMin === null) continue;
    const diffSeconds = startMin * 60 - clock.nowSeconds;
    if (diffSeconds <= 0 || diffSeconds > 30 * 60) continue;

    const diffMin = Math.ceil(diffSeconds / 60);
    const isTenMin = diffSeconds <= 10 * 60;
    const milestone = isTenMin ? "10m" : "30m";
    const venue = entry.is_online ? "Online" : entry.room || "Campus";
    const codePrefix = entry.code ? `${entry.code} ` : "";
    const startLabel = formatTime12h(entry.start_time);
    const endLabel = formatTime12h(entry.end_time);

    out.push({
      dedupeKey: `class:${entry.id}:${clock.dateKey}:${milestone}`,
      title: isTenMin
        ? `Starting in ${diffMin}m: ${codePrefix}${entry.subject}`
        : `Class in ${diffMin}m: ${codePrefix}${entry.subject}`,
      body: `${startLabel} – ${endLabel} • ${venue}`,
      route: "/timetable/",
      tag: `class-${entry.id}-${milestone}`,
      requireInteraction: isTenMin,
      renotify: true,
    });
  }
  return out;
}

function buildDueTaskMessages(
  tasks: DbTaskRow[],
  clock: ReturnType<typeof getMytClock>,
  nowMs: number
): PushMessage[] {
  const out: PushMessage[] = [];

  for (const task of tasks) {
    if (task.status === "Submitted") continue;
    const parts = parseYmdParts(task.due_date);
    if (!parts) continue;

    const dueUtcDayMs = Date.UTC(parts.y, parts.m - 1, parts.d);
    const diffDays = Math.round((dueUtcDayMs - clock.todayUtcMs) / (24 * 60 * 60 * 1000));
    const coursePart = task.course_code ? `${task.course_code} • ` : "";
    const dueTimePart = task.due_time ? `Due ${formatTime12h(task.due_time)}` : "Due today";

    // Timed 1-hour final warning
    const dueMin = parseTimeToMinutes(task.due_time);
    if (dueMin !== null) {
      const dueUtcMs = dueUtcDayMs + dueMin * 60 * 1000 - MYT_OFFSET_MS;
      const diffMs = dueUtcMs - nowMs;
      if (diffMs > 0 && diffMs <= 60 * 60 * 1000) {
        const minsLeft = Math.max(1, Math.ceil(diffMs / 60000));
        out.push({
          dedupeKey: `task:${task.id}:${clock.dateKey}:1h`,
          title: `Due in ${minsLeft}m: ${task.title}`,
          body: `${coursePart}${task.type} • ${dueTimePart}`,
          route: "/tasks/",
          tag: `task-${task.id}-1h`,
          requireInteraction: true,
          renotify: true,
        });
      }
    }

    if (clock.nowMinutes < 8 * 60) continue;

    let tagSuffix = "";
    let prefix = "";
    let urgent = false;
    if (diffDays === 3) {
      tagSuffix = "3d";
      prefix = "Assignment due in 3 days";
    } else if (diffDays === 1) {
      tagSuffix = "1d";
      prefix = "Assignment due tomorrow";
    } else if (diffDays === 0) {
      tagSuffix = "0d";
      prefix = "Assignment due today";
      urgent = true;
    }

    if (!tagSuffix) continue;

    out.push({
      dedupeKey: `task:${task.id}:${clock.dateKey}:${tagSuffix}`,
      title: `${prefix}: ${task.title}`,
      body: `${coursePart}${task.type} • ${dueTimePart}`,
      route: "/tasks/",
      tag: `task-${task.id}-${tagSuffix}`,
      requireInteraction: urgent,
      renotify: true,
    });
  }

  return out;
}

function buildDueEventMessages(
  events: DbEventRow[],
  nowMs: number
): PushMessage[] {
  const out: PushMessage[] = [];

  for (const ev of events) {
    const parts = parseYmdParts(ev.date);
    if (!parts) continue;
    const locOrType = ev.location?.trim() || ev.type;

    if (!ev.all_day && ev.start_time) {
      const startMin = parseTimeToMinutes(ev.start_time);
      if (startMin === null) continue;
      const startUtcMs =
        Date.UTC(parts.y, parts.m - 1, parts.d) + startMin * 60 * 1000 - MYT_OFFSET_MS;
      const diffMs = startUtcMs - nowMs;
      if (diffMs <= 0 || diffMs > 24 * 60 * 60 * 1000) continue;

      const isOneHour = diffMs <= 60 * 60 * 1000;
      const kind = isOneHour ? "event_1h" : "event_1d";
      const diffMins = Math.max(1, Math.ceil(diffMs / 60000));
      const startLabel = formatTime12h(ev.start_time);
      const endLabel = ev.end_time ? formatTime12h(ev.end_time) : "";
      const timeLabel = endLabel ? `${startLabel} – ${endLabel}` : startLabel;

      out.push({
        dedupeKey: `event:${ev.id}:${kind}:${ev.date}`,
        title: isOneHour ? `Event in ${diffMins}m: ${ev.title}` : `Upcoming event: ${ev.title}`,
        body: `${timeLabel} • ${locOrType}`,
        route: "/calendar/",
        tag: `event-${ev.id}-${kind}`,
        requireInteraction: isOneHour,
        renotify: true,
      });
    } else if (ev.all_day) {
      const dayBefore0800 = Date.UTC(parts.y, parts.m - 1, parts.d - 1, 8, 0) - MYT_OFFSET_MS;
      const eventDay0800 = Date.UTC(parts.y, parts.m - 1, parts.d, 8, 0) - MYT_OFFSET_MS;
      const eventDayEnd = Date.UTC(parts.y, parts.m - 1, parts.d, 23, 59, 59, 999) - MYT_OFFSET_MS;

      let kind = "";
      let prefix = "";
      let urgent = false;
      if (nowMs >= eventDay0800 && nowMs <= eventDayEnd) {
        kind = "event_morning";
        prefix = "Today";
        urgent = true;
      } else if (nowMs >= dayBefore0800 && nowMs < eventDay0800) {
        kind = "event_1d";
        prefix = "Tomorrow";
      }
      if (!kind) continue;

      out.push({
        dedupeKey: `event:${ev.id}:${kind}:${ev.date}`,
        title: `${prefix}: ${ev.title}`,
        body: `All day • ${locOrType}`,
        route: "/calendar/",
        tag: `event-${ev.id}-${kind}`,
        requireInteraction: urgent,
        renotify: true,
      });
    }
  }

  return out;
}

async function deliverToSubscriptions(
  admin: ReturnType<typeof createClient>,
  subs: PushSubRow[],
  msg: Omit<PushMessage, "dedupeKey">
): Promise<{ sent: number; failed: number; pruned: number }> {
  let sent = 0;
  let failed = 0;
  let pruned = 0;
  const payloadStr = JSON.stringify({
    title: msg.title,
    body: msg.body,
    route: msg.route,
    tag: msg.tag,
    silent: Boolean(msg.silent),
    renotify: msg.renotify !== false,
    requireInteraction: Boolean(msg.requireInteraction),
    vibrate: msg.vibrate || [200, 100, 200],
  });

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payloadStr,
          { TTL: 3600, urgency: "high" }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
          pruned += 1;
        } else {
          let host = "unknown";
          try {
            host = new URL(sub.endpoint).host;
          } catch {
            // ignore URL parse error
          }
          console.error("webpush failed", { statusCode, host });
        }
      }
    })
  );

  return { sent, failed, pruned };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: secrets, error: secretErr } = await admin.rpc("get_push_runtime_secrets");
  if (secretErr || !secrets) {
    return jsonResponse({ error: "Failed to load push runtime secrets" }, 500);
  }

  const vapidPublicKey = String(secrets.vapid_public_key || "");
  const vapidPrivateKey = String(secrets.vapid_private_key || "");
  const cronSecret = String(secrets.push_cron_secret || "");

  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse({ error: "VAPID keys not configured" }, 500);
  }

  webpush.setVapidDetails(VAPID_SUBJECT, vapidPublicKey, vapidPrivateKey);

  const url = new URL(req.url);
  const action = (url.searchParams.get("action") || "").trim();

  if (req.method === "GET" && action === "vapid-public-key") {
    return jsonResponse({ publicKey: vapidPublicKey }, 200);
  }

  if (req.method === "POST" && action === "test-push") {
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) {
      return jsonResponse({ error: "Missing bearer token" }, 401);
    }
    const { data: authData, error: authErr } = await admin.auth.getUser(jwt);
    if (authErr || !authData?.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let delaySeconds = 0;
    try {
      const body = await req.json();
      if (body && typeof body.delaySeconds === "number" && Number.isFinite(body.delaySeconds)) {
        delaySeconds = Math.max(0, Math.min(10, Math.round(body.delaySeconds)));
      }
    } catch {
      // Optional JSON body
    }

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth,notifications_enabled,class_reminders,task_reminders,event_reminders")
      .eq("user_id", authData.user.id);

    const activeSubs = (subs as PushSubRow[] | null) || [];
    if (activeSubs.length === 0) {
      return jsonResponse({
        ok: false,
        sent: 0,
        failed: 0,
        subscriptionCount: 0,
        error: "No registered phone push subscription found for this account yet.",
      });
    }

    const testMessage: Omit<PushMessage, "dedupeKey"> = {
      title: "UniKL Hub Background Push",
      body: "Success! Lock-screen and closed-app phone notifications are active.",
      route: "/settings/",
      tag: `unikl-test-${Date.now()}`,
      silent: false,
      requireInteraction: false,
      renotify: true,
      vibrate: [200, 100, 200],
    };

    if (
      delaySeconds > 0 &&
      typeof EdgeRuntime !== "undefined" &&
      typeof EdgeRuntime.waitUntil === "function"
    ) {
      EdgeRuntime.waitUntil(
        (async () => {
          await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
          await deliverToSubscriptions(admin, activeSubs, testMessage);
        })()
      );

      return jsonResponse({
        ok: true,
        scheduled: true,
        delaySeconds,
        sent: activeSubs.length,
        failed: 0,
        pruned: 0,
        subscriptionCount: activeSubs.length,
      });
    }

    if (delaySeconds > 0) {
      await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
    }

    const res = await deliverToSubscriptions(admin, activeSubs, testMessage);

    return jsonResponse({
      ok: res.sent > 0,
      scheduled: false,
      sent: res.sent,
      failed: res.failed,
      pruned: res.pruned,
      subscriptionCount: activeSubs.length,
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method Not Allowed" }, 405);
  }

  const providedCronSecret = (req.headers.get("x-push-cron-secret") || "").trim();
  if (!cronSecret || providedCronSecret !== cronSecret) {
    return jsonResponse({ error: "Unauthorized cron trigger" }, 401);
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const clock = getMytClock(nowMs);

  let pomodoroSent = 0;
  let reminderSent = 0;
  let prunedTotal = 0;

  // 1. Dispatch overdue Pomodoro completion alerts
  const { data: duePomodoros } = await admin
    .from("pomodoro_push_schedules")
    .select("user_id,phase,status,phase_ends_at,study_minutes,break_minutes,notified_for_end_at")
    .eq("status", "running")
    .lte("phase_ends_at", nowIso);

  const dueRows = ((duePomodoros as PomodoroScheduleRow[] | null) || []).filter(
    (r) => r.phase_ends_at && r.notified_for_end_at !== r.phase_ends_at
  );

  for (const row of dueRows) {
    // Claim before sending to prevent duplicate notifications across concurrent runs
    const { error: claimErr } = await admin
      .from("pomodoro_push_schedules")
      .update({ notified_for_end_at: row.phase_ends_at, updated_at: nowIso })
      .eq("user_id", row.user_id)
      .eq("phase_ends_at", row.phase_ends_at);
    if (claimErr) continue;

    const { data: userSubs } = await admin
      .from("push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth,notifications_enabled,class_reminders,task_reminders,event_reminders")
      .eq("user_id", row.user_id);

    const subs = (userSubs as PushSubRow[] | null) || [];
    if (subs.length === 0) continue;

    const title =
      row.phase === "study" ? "Study session complete!" : "Break time is over!";
    const body =
      row.phase === "study"
        ? `Time is up! Tap to stop the alarm and start your ${row.break_minutes}-minute break.`
        : `Break is over! Tap to start your next ${row.study_minutes}-minute study session.`;

    const res = await deliverToSubscriptions(admin, subs, {
      title,
      body,
      route: "/pomodoro/",
      tag: "pomodoro-ringing",
      requireInteraction: true,
      renotify: true,
      vibrate: [250, 100, 250, 100, 250],
    });
    pomodoroSent += res.sent;
    prunedTotal += res.pruned;
  }

  // 2. Dispatch academic reminders (classes, tasks, calendar events)
  const { data: allSubs } = await admin
    .from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth,notifications_enabled,class_reminders,task_reminders,event_reminders")
    .eq("notifications_enabled", true);

  const subsByUser = new Map<string, PushSubRow[]>();
  for (const sub of (allSubs as PushSubRow[] | null) || []) {
    const list = subsByUser.get(sub.user_id) || [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  for (const [userId, subs] of subsByUser.entries()) {
    const wantClasses = subs.some((s) => s.class_reminders);
    const wantTasks = subs.some((s) => s.task_reminders);
    const wantEvents = subs.some((s) => s.event_reminders);
    if (!wantClasses && !wantTasks && !wantEvents) continue;

    const [classesRes, tasksRes, eventsRes, logsRes] = await Promise.all([
      wantClasses
        ? admin.from("classes").select("id,user_id,code,subject,room,is_online,day,start_time,end_time").eq("user_id", userId)
        : Promise.resolve({ data: [] }),
      wantTasks
        ? admin.from("tasks").select("id,user_id,title,course_code,type,due_date,due_time,status").eq("user_id", userId).neq("status", "Submitted")
        : Promise.resolve({ data: [] }),
      wantEvents
        ? admin.from("calendar_events").select("id,user_id,title,type,date,all_day,start_time,end_time,location").eq("user_id", userId)
        : Promise.resolve({ data: [] }),
      admin.from("push_delivery_log").select("dedupe_key").eq("user_id", userId),
    ]);

    const sentKeys = new Set(
      (((logsRes.data as Array<{ dedupe_key: string }> | null) || []).map((r) => r.dedupe_key))
    );

    const candidates: PushMessage[] = [];
    if (wantClasses) {
      candidates.push(
        ...buildDueClassMessages((classesRes.data as DbClassRow[] | null) || [], clock)
      );
    }
    if (wantTasks) {
      candidates.push(
        ...buildDueTaskMessages((tasksRes.data as DbTaskRow[] | null) || [], clock, nowMs)
      );
    }
    if (wantEvents) {
      candidates.push(
        ...buildDueEventMessages((eventsRes.data as DbEventRow[] | null) || [], nowMs)
      );
    }

    const fresh = candidates.filter((msg) => !sentKeys.has(msg.dedupeKey));
    if (fresh.length === 0) continue;

    await admin.from("push_delivery_log").upsert(
      fresh.map((m) => ({ user_id: userId, dedupe_key: m.dedupeKey, sent_at: nowIso })),
      { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }
    );

    for (const msg of fresh) {
      const targetSubs = subs.filter((s) => {
        if (msg.dedupeKey.startsWith("class:")) return s.class_reminders;
        if (msg.dedupeKey.startsWith("task:")) return s.task_reminders;
        if (msg.dedupeKey.startsWith("event:")) return s.event_reminders;
        return true;
      });
      if (targetSubs.length === 0) continue;
      const res = await deliverToSubscriptions(admin, targetSubs, msg);
      reminderSent += res.sent;
      prunedTotal += res.pruned;
    }
  }

  // Prune old delivery logs (> 14 days)
  const cutoffIso = new Date(nowMs - 14 * 24 * 60 * 60 * 1000).toISOString();
  await admin.from("push_delivery_log").delete().lt("sent_at", cutoffIso);

  return jsonResponse({
    ok: true,
    pomodoroSent,
    reminderSent,
    pruned: prunedTotal,
    checkedUsers: subsByUser.size,
  });
});
