import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const INACTIVITY_LIMIT_DAYS = 180;
const WARN_30D_AT_DAYS = 150;
const WARN_7D_AT_DAYS = 173;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PROFILE_PAGE_SIZE = 500;
const STORAGE_LIST_LIMIT = 100;
const STORAGE_REMOVE_CHUNK = 100;
const ZEPTOMAIL_ENDPOINT = "https://api.zeptomail.com/v1.1/email";
const ZEPTOMAIL_FROM_ADDRESS = "noreply@uniklhub.com";
const ZEPTOMAIL_FROM_NAME = "UniKL Hub";
const ZEPTOMAIL_TIMEOUT_MS = 9000;
const APP_URL = "https://unikl-hub.vercel.app/";
const ACHIEVEMENT_BUCKET = "achievement-photos";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-cleanup-secret",
};

interface ProfileCandidateRow {
  id: string;
  name: string | null;
  is_admin: boolean | null;
  last_active_at: string | null;
  inactivity_warn_30d_sent_at: string | null;
  inactivity_warn_7d_sent_at: string | null;
}

type RetentionStage = "active" | "warn_30d" | "warn_7d" | "delete" | "admin_exempt";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i += 1) {
    const byteA = i < bufA.length ? bufA[i] : 0;
    const byteB = i < bufB.length ? bufB[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function computeInactiveDays(lastActiveAt: string | null, nowMs: number): number {
  if (!lastActiveAt || typeof lastActiveAt !== "string") return 0;
  const activeMs = Date.parse(lastActiveAt);
  if (!Number.isFinite(activeMs)) return 0;
  const elapsedMs = nowMs - activeMs;
  if (elapsedMs <= 0) return 0;
  return Math.floor(elapsedMs / MS_PER_DAY);
}

function evaluateRetention(
  row: ProfileCandidateRow,
  nowMs: number
): { stage: RetentionStage; inactiveDays: number; daysRemaining: number } {
  const inactiveDays = computeInactiveDays(row.last_active_at, nowMs);

  if (row.is_admin === true) {
    return { stage: "admin_exempt", inactiveDays, daysRemaining: INACTIVITY_LIMIT_DAYS };
  }

  if (
    !row.last_active_at ||
    typeof row.last_active_at !== "string" ||
    !Number.isFinite(Date.parse(row.last_active_at))
  ) {
    return { stage: "active", inactiveDays: 0, daysRemaining: INACTIVITY_LIMIT_DAYS };
  }

  if (inactiveDays >= INACTIVITY_LIMIT_DAYS) {
    return { stage: "delete", inactiveDays, daysRemaining: 0 };
  }

  const hasWarn7d =
    typeof row.inactivity_warn_7d_sent_at === "string" &&
    row.inactivity_warn_7d_sent_at.trim().length > 0;
  if (inactiveDays >= WARN_7D_AT_DAYS && !hasWarn7d) {
    return {
      stage: "warn_7d",
      inactiveDays,
      daysRemaining: Math.max(1, INACTIVITY_LIMIT_DAYS - inactiveDays),
    };
  }

  const hasWarn30d =
    typeof row.inactivity_warn_30d_sent_at === "string" &&
    row.inactivity_warn_30d_sent_at.trim().length > 0;
  if (
    inactiveDays >= WARN_30D_AT_DAYS &&
    inactiveDays < WARN_7D_AT_DAYS &&
    !hasWarn30d
  ) {
    return {
      stage: "warn_30d",
      inactiveDays,
      daysRemaining: Math.max(1, INACTIVITY_LIMIT_DAYS - inactiveDays),
    };
  }

  return {
    stage: "active",
    inactiveDays,
    daysRemaining: Math.max(0, INACTIVITY_LIMIT_DAYS - inactiveDays),
  };
}

function formatScheduledDeletionDate(lastActiveAt: string, nowMs: number): string {
  const activeMs = Date.parse(lastActiveAt);
  const deletionMs = Number.isFinite(activeMs)
    ? activeMs + INACTIVITY_LIMIT_DAYS * MS_PER_DAY
    : nowMs;
  return new Date(Math.max(deletionMs, nowMs)).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kuala_Lumpur",
  });
}

function buildWarningEmailContent(opts: {
  kind: "warn_30d" | "warn_7d";
  studentName: string;
  inactiveDays: number;
  daysRemaining: number;
  deletionDateLabel: string;
}): { subject: string; htmlbody: string } {
  const safeName = escapeHtml(opts.studentName.trim() || "UniKL Student");
  const isFinal = opts.kind === "warn_7d";
  const subject = isFinal
    ? "Final Notice: Your UniKL Hub account will be deleted in 7 days"
    : "Action Required: Your UniKL Hub account will be deleted in 30 days";
  const badgeText = isFinal ? "FINAL 7-DAY WARNING" : "30-DAY INACTIVITY NOTICE";
  const badgeColor = isFinal ? "#e11d48" : "#d97706";
  const leadText = isFinal
    ? `Your UniKL Hub account has been inactive for <strong>${opts.inactiveDays} days</strong>. Under our 6-month (180-day) account retention policy, your account and all synced records will be permanently deleted in approximately <strong>${opts.daysRemaining} day${opts.daysRemaining === 1 ? "" : "s"}</strong> (on or after <strong>${escapeHtml(opts.deletionDateLabel)}</strong>).`
    : `Your UniKL Hub account has been inactive for <strong>${opts.inactiveDays} days</strong>. Under our 6-month (180-day) account retention policy, inactive accounts are permanently deleted after 180 days (around <strong>${escapeHtml(opts.deletionDateLabel)}</strong>, roughly <strong>${opts.daysRemaining} days</strong> remaining).`;

  const htmlbody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#081226; color:#e2e8f0; padding:32px 16px;">
    <div style="max-width:560px; margin:0 auto; background:#0e1d38; border:1px solid #1b325c; border-radius:20px; padding:28px;">
      <div style="margin-bottom:16px;">
        <span style="display:inline-block; background:${badgeColor}; color:#ffffff; font-size:11px; font-weight:800; letter-spacing:0.06em; padding:5px 12px; border-radius:999px;">
          ${badgeText}
        </span>
      </div>
      <h1 style="margin:0 0 12px; font-size:20px; line-height:1.35; color:#ffffff;">
        Keep Your UniKL Hub Account Active
      </h1>
      <p style="margin:0 0 14px; font-size:14px; line-height:1.6; color:#cbd5e1;">
        Hi ${safeName},
      </p>
      <p style="margin:0 0 14px; font-size:14px; line-height:1.6; color:#cbd5e1;">
        ${leadText}
      </p>
      <p style="margin:0 0 22px; font-size:14px; line-height:1.6; color:#cbd5e1;">
        To keep your timetable, GPA/CGPA history, attendance records, tasks, achievements, and finance tracker, simply open UniKL Hub and sign in once. Your inactivity timer resets automatically.
      </p>
      <div style="margin:24px 0;">
        <a href="${APP_URL}" style="display:inline-block; background:#f0a71b; color:#081226; font-weight:800; font-size:14px; text-decoration:none; padding:12px 22px; border-radius:12px;">
          Sign In to Keep Account Active
        </a>
      </div>
      <p style="margin:0; font-size:12px; line-height:1.5; color:#94a3b8;">
        If you no longer need your UniKL Hub account, no action is required—your data will be permanently deleted automatically at 180 days of inactivity.
      </p>
    </div>
  </div>`;

  return { subject, htmlbody };
}

async function sendZeptoMailWarning(opts: {
  apiKey: string;
  toEmail: string;
  toName: string;
  subject: string;
  htmlbody: string;
}): Promise<{ ok: boolean; status?: number; errorCode?: string }> {
  const cleanKey = opts.apiKey.trim().replace(/^Zoho-enczapikey\s+/i, "");
  if (!cleanKey) {
    return { ok: false, errorCode: "zeptomail_missing_key" };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ZEPTOMAIL_TIMEOUT_MS);

  try {
    const res = await fetch(ZEPTOMAIL_ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Zoho-enczapikey ${cleanKey}`,
      },
      body: JSON.stringify({
        from: {
          address: ZEPTOMAIL_FROM_ADDRESS,
          name: ZEPTOMAIL_FROM_NAME,
        },
        to: [
          {
            email_address: {
              address: opts.toEmail,
              name: opts.toName || "UniKL Student",
            },
          },
        ],
        subject: opts.subject,
        htmlbody: opts.htmlbody,
      }),
    });

    if (!res.ok) {
      return { ok: false, status: res.status, errorCode: `zeptomail_http_${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, errorCode: "zeptomail_timeout" };
    }
    return { ok: false, errorCode: "zeptomail_network_error" };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function listUserAchievementFilesRecursive(
  admin: ReturnType<typeof createClient>,
  prefix: string
): Promise<{ paths: string[]; errorCode?: string }> {
  const collected: string[] = [];
  const queue: string[] = [prefix.replace(/^\/+|\/+$/g, "")];

  while (queue.length > 0) {
    const folder = queue.shift()!;
    let offset = 0;

    while (true) {
      const { data, error } = await admin.storage
        .from(ACHIEVEMENT_BUCKET)
        .list(folder, {
          limit: STORAGE_LIST_LIMIT,
          offset,
          sortBy: { column: "name", order: "asc" },
        });

      if (error) {
        return { paths: [], errorCode: "storage_list_failed" };
      }

      const items = data || [];
      for (const item of items) {
        if (!item?.name) continue;
        const fullPath = `${folder}/${item.name}`;
        if (item.id === null) {
          queue.push(fullPath);
        } else {
          collected.push(fullPath);
        }
      }

      if (items.length < STORAGE_LIST_LIMIT) {
        break;
      }
      offset += items.length;
    }
  }

  return { paths: collected };
}

async function purgeUserAchievementPhotos(
  admin: ReturnType<typeof createClient>,
  userId: string
): Promise<{ ok: boolean; deletedCount: number; errorCode?: string }> {
  const listed = await listUserAchievementFilesRecursive(admin, userId);
  if (listed.errorCode) {
    return { ok: false, deletedCount: 0, errorCode: listed.errorCode };
  }

  if (listed.paths.length === 0) {
    return { ok: true, deletedCount: 0 };
  }

  let deletedCount = 0;
  for (let i = 0; i < listed.paths.length; i += STORAGE_REMOVE_CHUNK) {
    const chunk = listed.paths.slice(i, i + STORAGE_REMOVE_CHUNK);
    const { error } = await admin.storage.from(ACHIEVEMENT_BUCKET).remove(chunk);
    if (error) {
      return { ok: false, deletedCount, errorCode: "storage_remove_failed" };
    }
    deletedCount += chunk.length;
  }

  return { ok: true, deletedCount };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return jsonResponse({ error: "Method Not Allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  // Load primary cron secret from Vault via service_role-only RPC + optional env fallback
  const { data: secrets, error: secretErr } = await admin.rpc(
    "get_cleanup_runtime_secrets"
  );
  const vaultSecret =
    !secretErr && secrets && typeof secrets.cleanup_cron_secret === "string"
      ? secrets.cleanup_cron_secret.trim()
      : "";
  const envSecret = (Deno.env.get("CLEANUP_CRON_SECRET") || "").trim();

  if (!vaultSecret && !envSecret) {
    return jsonResponse({ error: "Cleanup cron secret not configured" }, 500);
  }

  const providedSecret = (req.headers.get("x-cleanup-secret") || "").trim();
  const authorized =
    (vaultSecret.length > 0 && constantTimeEqual(providedSecret, vaultSecret)) ||
    (envSecret.length > 0 && constantTimeEqual(providedSecret, envSecret));

  if (!authorized) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const url = new URL(req.url);
  const dryRunParam = url.searchParams.get("dry_run");
  const dryRun = dryRunParam === "true";

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoff150DaysIso = new Date(nowMs - WARN_30D_AT_DAYS * MS_PER_DAY).toISOString();
  const zeptoMailApiKey = (Deno.env.get("ZEPTOMAIL_API_KEY") || "").trim();

  let scanned = 0;
  let warned30d = 0;
  let warned7d = 0;
  let deleted = 0;
  let skippedAdmins = 0;
  let storageFilesDeleted = 0;
  const errors: string[] = [];

  // Collect all paginated candidate rows first so deletions cannot shift PostgREST .range() offsets.
  const candidates: ProfileCandidateRow[] = [];
  let offset = 0;

  while (true) {
    const { data: page, error: queryErr } = await admin
      .from("profiles")
      .select(
        "id,name,is_admin,last_active_at,inactivity_warn_30d_sent_at,inactivity_warn_7d_sent_at"
      )
      .or("is_admin.is.null,is_admin.eq.false")
      .lte("last_active_at", cutoff150DaysIso)
      .order("id", { ascending: true })
      .range(offset, offset + PROFILE_PAGE_SIZE - 1);

    if (queryErr) {
      errors.push("profiles_query_failed");
      console.error("cleanup-inactive-accounts query failed");
      break;
    }

    const rows = (page as ProfileCandidateRow[] | null) || [];
    candidates.push(...rows);

    if (rows.length < PROFILE_PAGE_SIZE) {
      break;
    }
    offset += rows.length;
  }

  scanned = candidates.length;

  for (const row of candidates) {
    // Defense-in-depth strict admin protection
    if (row.is_admin === true) {
      skippedAdmins += 1;
      continue;
    }

    const evaluation = evaluateRetention(row, nowMs);
    if (evaluation.stage === "admin_exempt") {
      skippedAdmins += 1;
      continue;
    }

    if (evaluation.stage === "active") {
      continue;
    }

    if (evaluation.stage === "delete") {
      if (dryRun) {
        deleted += 1;
        continue;
      }

      const purge = await purgeUserAchievementPhotos(admin, row.id);
      if (!purge.ok) {
        errors.push(purge.errorCode || "storage_cleanup_failed");
        continue;
      }
      storageFilesDeleted += purge.deletedCount;

      const { error: deleteErr } = await admin.auth.admin.deleteUser(row.id);
      if (deleteErr) {
        errors.push("delete_user_failed");
        continue;
      }

      deleted += 1;
      continue;
    }

    // Warning stage: warn_30d or warn_7d
    if (dryRun) {
      if (evaluation.stage === "warn_7d") warned7d += 1;
      else warned30d += 1;
      continue;
    }

    if (!zeptoMailApiKey) {
      errors.push("ZEPTOMAIL_API_KEY not configured");
      continue;
    }

    const { data: userData, error: userErr } = await admin.auth.admin.getUserById(row.id);
    const userEmail = userData?.user?.email?.trim() || "";
    if (userErr || !userEmail) {
      errors.push(userErr ? "get_user_failed" : "missing_user_email");
      continue;
    }

    const deletionDateLabel = formatScheduledDeletionDate(
      row.last_active_at || nowIso,
      nowMs
    );
    const emailPayload = buildWarningEmailContent({
      kind: evaluation.stage,
      studentName: row.name || "UniKL Student",
      inactiveDays: evaluation.inactiveDays,
      daysRemaining: evaluation.daysRemaining,
      deletionDateLabel,
    });

    const mailRes = await sendZeptoMailWarning({
      apiKey: zeptoMailApiKey,
      toEmail: userEmail,
      toName: row.name || "UniKL Student",
      subject: emailPayload.subject,
      htmlbody: emailPayload.htmlbody,
    });

    if (!mailRes.ok) {
      errors.push(mailRes.errorCode || "zeptomail_send_failed");
      continue;
    }

    const stampField =
      evaluation.stage === "warn_7d"
        ? { inactivity_warn_7d_sent_at: nowIso }
        : { inactivity_warn_30d_sent_at: nowIso };

    const { error: updateErr } = await admin
      .from("profiles")
      .update(stampField)
      .eq("id", row.id);

    if (updateErr) {
      errors.push("profile_warn_stamp_failed");
      continue;
    }

    if (evaluation.stage === "warn_7d") {
      warned7d += 1;
    } else {
      warned30d += 1;
    }
  }

  // Record privacy-safe summary row (zero PII)
  const { error: logErr } = await admin.from("account_cleanup_log").insert({
    run_at: nowIso,
    dry_run: dryRun,
    action: errors.length > 0 && scanned === 0 ? "error" : "summary",
    scanned_count: scanned,
    warned_30d_count: warned30d,
    warned_7d_count: warned7d,
    deleted_count: deleted,
    skipped_admin_count: skippedAdmins,
    storage_files_deleted: storageFilesDeleted,
    details: {
      error_count: errors.length,
      errors: errors.slice(0, 50),
    },
  });
  if (logErr) {
    errors.push("audit_log_insert_failed");
    console.error("cleanup-inactive-accounts audit log insert failed");
  }

  return jsonResponse({
    ok: true,
    dryRun,
    scanned,
    warned30d,
    warned7d,
    deleted,
    skippedAdmins,
    storageFilesDeleted,
    errorCount: errors.length,
    errors: errors.slice(0, 50),
  });
});
