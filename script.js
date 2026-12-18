const SUPABASE_URL = 'https://ckyqknlxmjqlkqnxhgef.supabase.co';
const SUPABASE_PUB_KEY = "sb_publishable_lQ27fzzwJf27dUWPEW8UQA_NTY7naO6";
if (!window.__supabase_client) {
  window.__supabase_client = supabase.createClient(SUPABASE_URL, SUPABASE_PUB_KEY);
}
const client = window.__supabase_client;

let cities = [];
let selectedHour = null;
let hourlyCurrentDateKey = '';
let isDailyPage = false;
let isHourlyPage = false;
let createAnonSessionPromise = null;  // session promise-tracking with global scope
const BACKUP_EMAIL_STREAK = 3;
const BACKUP_EMAIL_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;

const FORECAST_SOURCES = {
  "Los Angeles": "https://forecast.weather.gov/MapClick.php?lat=33.9425&lon=-118.409",
  "Houston": "https://forecast.weather.gov/MapClick.php?lat=29.6524&lon=-95.2772",
  "New York City": "https://forecast.weather.gov/MapClick.php?lat=40.7833546&lon=-73.9649732",
};
let lazyModeActive = false;
let lazyEdited = false;
let lazyPenaltyAppliedForDate = new Set();
let lazyPendingContinuation = null;
let lazyPendingForecastDate = null;
let lazyUsed = false;

// Time helpers
const TIMEZONE_ET = "America/New_York";
const TIMEZONE_PT = "America/Los_Angeles";
const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];
let lastPTDateForUi = getPTTodayYmd();
const HOURLY_LABELS = getDailyCutoffHour(TIMEZONE_PT) === 12
    ? ["11 AM", "5 PM"]
    : ["10 AM", "4 PM"];
const HOURLY_GAME_SWITCH_HOUR = getDailyCutoffHour(TIMEZONE_PT) === 12 ? 17 : 16;
const STATIONS = { "Los Angeles": "LAX", "Houston": "HOU", "New York City": "NYC", };
const CITY_STREAK_THRESHOLD = Object.keys(STATIONS).length;  // get number of cities for streak threshold
const CITY_EMOJIS = {
  "Los Angeles": "🎬",
  "Houston": "🤠",
  "New York City": "🗽",
  "Toronto": "🍁"
};

function normalizeCityKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchLazyForecasts() {
  const parser = (text) => {
    const highMatch = text.match(/High[:\s]+(\d{1,3})/i);
    const lowMatch = text.match(/Low[:\s]+(\d{1,3})/i);
    return {
      high: highMatch ? Number(highMatch[1]) : null,
      low: lowMatch ? Number(lowMatch[1]) : null,
    };
  };

  const results = {};
  for (const [city, url] of Object.entries(FORECAST_SOURCES)) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Failed to fetch ${city} data`);
      const html = await resp.text();
      results[city] = parser(html);
    } catch (err) {
      console.warn("Lazy forecast fetch error:", city, err);
      results[city] = { high: null, low: null };
    }
  }
  return results;
}

function toggleLazyBadge(show) {
  const badge = document.getElementById("lazyForecastBadge");
  if (!badge) return;
  badge.classList.toggle("hidden", !show);
}

function markLazyEdited() {
  lazyEdited = true;
  toggleLazyBadge(false);
}

// Helper to return full obs URL for a city object
function getObsUrl(cityObj) {
  const directStation = cityObj?.station;
  const stationCode = directStation || STATIONS[normalizeCityKey(cityObj?.name || cityObj?.city || cityObj?.label)];
  if (!stationCode) return '';
  return `https://www.weather.gov/wrh/timeseries?site=K${encodeURIComponent(stationCode)}`;
}

export function setStatus(html, append = false) {
  const status = document.getElementById('status');
  if (!status) return;

  status.innerHTML = append && status.innerHTML
    ? `${status.innerHTML}<br>${html}`
    : html;
}

function detectPageMode() {
  isDailyPage = !!document.getElementById('tempsForm');
  isHourlyPage = !!document.getElementById('hourlyForm');
}

export function isValidEmail(email) {
  return /^\S+@\S+\.\S+$/.test(email);
}

export function isInvalidRefreshTokenError(err) { 
  const msg = String(err?.message || err?.error_description || "");
  return (
    err?.status === 400 &&
    (err?.code === "invalid_refresh_token" ||
      err?.code === "refresh_token_not_found" ||
      err?.code === "invalid_grant" ||
      /Invalid Refresh Token/i.test(msg) ||
      /refresh token not found/i.test(msg))
  );
}

const PROJECT_REF = new URL(SUPABASE_URL).hostname.split('.')[0];
export function clearSupabaseAuthStorage() {
  const collectAndRemove = (store) => {
    const keys = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key) continue;
      if (
        key === "supabase.auth.token" ||
        key === `sb-${PROJECT_REF}-auth-token` ||
        (key.startsWith("sb-") && key.includes("auth-token"))
      ) {
        keys.push(key);
      }
    }
    for (const key of keys) store.removeItem(key);
  };

  try {
    collectAndRemove(localStorage);
    collectAndRemove(sessionStorage);
  } catch (_) {}
}

export async function recoverByResettingAuth({ allowAnonymous = false } = {}) {    // auto recover from stale/invalid refresh token
  try { await client.auth.signOut({ scope: "global" }); } catch (_) {}
  clearSupabaseAuthStorage();

  if (!allowAnonymous) return null;
  return createAnonymousSession();
}

const BACKUP_USERNAME_INPUT_HINT = "Your 5+ day streak unlocked a backup account option. " + "This helps protect your streak and score across devices.\n\n" +
  "Username: alphanumeric only, 3-16 chars.";

export function getBackupUsernameFromMetadata(user) {
  return (
    user?.user_metadata?.display_name ||
    user?.user_metadata?.public_username ||
    user?.user_metadata?.username ||
    ""
  ).trim();
}

export async function syncPublicUsersTable(uid, updates) {
  if (!uid || !updates || Object.keys(updates).length === 0) return { ok: true };

  const payload = { id: uid, ...updates };

  const { error } = await client  // update existing row by id, add row if missing
    .from("users")
    .upsert(payload, { onConflict: "id" });

  if (error) {
    return {
      ok: false,
      message: `Failed to sync users table (${Object.keys(updates).join(", ")}): ${error.message}`
    };
  }

  return { ok: true };
}

export async function claimBackupEmail(uid, rawEmail) {
  const raw = String(rawEmail || "").trim();
  if (!raw) return { ok: false, message: "Email cannot be empty" };

  const normalized = raw.toLowerCase();
  if (!isValidEmail(normalized)) {
    return { ok: false, message: "Invalid email format" };
  }

  const { data: currentSession, error: meErr } = await client.auth.getUser();
  if (meErr || !currentSession?.user) {
    return { ok: false, message: "Logged-in user not found; cannot save backup email" };
  }

  if (currentSession.user.id !== uid) {
    return {
      ok: false,
      message: "Auth mismatch: cannot save backup email for a different user"
    };
  }

  const { data, error } = await client.auth.updateUser({
    email: normalized
  });

  if (error) {
    return { ok: false, message: `Could not save email to auth.users: ${error.message}` };
  }

  const syncRes = await syncPublicUsersTable(uid, { email: normalized });
  if (!syncRes.ok) {
    return {
      ok: false,
      message: `Email saved to auth.users, but users table sync failed: ${syncRes.message}`
    };
  }

  return {
    ok: true,
    value: normalized,
    needsConfirmation: !Boolean(data?.user?.email_confirmed_at),
    user: data?.user || null
  };
}

export async function claimBackupUsername(uid, rawUsername) {
  const raw = String(rawUsername || "").trim();
  if (!raw) return { ok: false, message: "Username cannot be empty" };

  const normalized = raw.toLowerCase();
  if (!/^[a-zA-Z0-9]{3,16}$/.test(normalized)) {
    return {
      ok: false,
      message: "Username must be 3-16 characters and contain letters or numbers"
    };
  }

  const { data, error } = await client.rpc("claim_public_username", {  // save username in public.users table
    p_user_id: uid,
    p_desired_username: normalized
  });

  if (error) {
    return { ok: false, message: `Username save failed: ${error.message}` };
  }
  if (data === null || data === false) {
    return { ok: false, message: "That username is already taken" };
  }

  // Sync users table username col explicitly
  const syncRes = await syncPublicUsersTable(uid, { username: normalized });
  if (!syncRes.ok) {
    return {
      ok: false,
      message: `Username reserved, but users table sync failed: ${syncRes.message}`
    };
  }

  try {
    const { data: currentSession } = await client.auth.getUser();
    if (!currentSession?.user) {
      return {
        ok: false,
        message: "Logged-in user not found. Username reserved, but display name update skipped"
      };
    }

    if (currentSession.user.id !== uid) {
      return {
        ok: false,
        message: "Username reserved, but auth metadata update skipped (UID mismatch)"
      };
    }

    const { error: authErr } = await client.auth.updateUser({  // write to auth.users display name field
      data: {
        username: normalized,
        public_username: normalized,
        display_name: normalized
      }
    });

    if (authErr) {
      return {
        ok: false,
        message: `Username reserved, but auth metadata update failed: ${authErr.message}`
      };
    }
  } catch (e) {
    return {
      ok: false,
      message: `Username reserved, but metadata sync failed: ${String(e?.message || e)}`
    };
  }

  return { ok: true, value: normalized };
}

// Prompt user to save email & username
export async function promptAndSaveBackupEmail() {

  const {
    data: { user },
    error: userErr
  } = await client.auth.getUser();

  if (userErr || !user) return;
  const needsEmail = !user.email;
  const needsUsername = !Boolean(getBackupUsernameFromMetadata(user));

  if (!needsEmail && !needsUsername) return;
    const { data: stats, error: statsErr } = await client
    .from("user_stats")
    .select("current_streak,record_streak")
    .eq("user_id", user.id)
    .maybeSingle();
  
  if (statsErr || !stats) return;  
  const recordStreak = Math.max(
    Number(stats.current_streak) || 0,
    Number(stats.record_streak) || 0
  );

  const lastPromptedAt = user.user_metadata?.backup_email_prompted_at;
  if (!isPromptDue(recordStreak, lastPromptedAt)) return;
  
  const saved = [];
  let emailNeedsConfirm = false;

  if (needsEmail) {
    const raw = window.prompt(
      `🎉 You've unlocked Account Backup! Save a backup email to recover your account across devices:`
    );

    if (!raw) {
      await markBackupEmailPrompt();
      return;
    }

    const claimed = await claimBackupEmail(user.id, raw);
    if (!claimed.ok) {
      setStatus(`<span style="color:red;"> ${claimed.message}</span>`);
      await markBackupEmailPrompt();
      return;
    }
    saved.push("email");
    emailNeedsConfirm = !!claimed.needsConfirmation;
  }

  if (needsUsername) {
    const raw = window.prompt(BACKUP_USERNAME_INPUT_HINT);

    if (!raw) {
      await markBackupEmailPrompt();
      return;
    }

    const claimed = await claimBackupUsername(user.id, raw);
    if (!claimed.ok) {
      setStatus(`<span style="color:red;"> ${claimed.message}</span>`);
      await markBackupEmailPrompt();
      return;
    }
    saved.push("username");
  }

  await client.auth.updateUser({ data: { backup_email_prompted_at: null } });

  if (saved.length) {
    const confirmHint = emailNeedsConfirm
      ? " Check your inbox to confirm email for magic link recovery"
      : "";
    setStatus(
      `<span style="color:green;"> Backup info saved (${saved.join(", ")}). Your progress is now safe ✅${confirmHint}</span>`
    );
  }
}

export function getUserIdFromAuthPayload(data) {
  return data?.user?.id || data?.session?.user?.id || null;
}

export function getSessionFromAuthPayload(data) {
  return data?.session || null;
}

// Create new anon session & upsert new uid into users table before writing forecasts
export async function createAnonymousSession() {
  try {
    const { data, error } = await client.auth.signInAnonymously();
    if (error) {
      console.error("Anon sign-in error:", error.message);
      return null;
    }

    const session = getSessionFromAuthPayload(data);
    const uid = getUserIdFromAuthPayload(data);    // handles data.user?.id or data.session?.user?.id
    if (!uid || !session) {
      console.error("Anon sign-in returned no user id:", data);
      return null;
    }

    const syncRows = [{ id: uid, created_at: new Date().toISOString() }];

    let usersError = null;
    for (const row of syncRows) {
      const { error: upsertError } = await client
        .from("users")
        .upsert(row, { onConflict: "id" });

      if (!upsertError) {
        usersError = null;
        break;
      }

      usersError = upsertError;

      if (upsertError.code !== "42703") {    // retry fallback row only for unknown-column errors, 42703 is undefined column
        break;
      }
    }

    if (usersError) {
      console.error("Failed to upsert public users row:", usersError.message);
      return null;
    }

    userId = uid;
    return session;
  } catch (err) {
    console.error("Unexpected anon sign-in error:", err?.message || err);
    return null;
  }
}

const AUTH_CALLBACK_URL = `${window.location.origin}/auth/callback`;
const MAGIC_LINK_RESEND_COOLDOWN_MS = 45_000;

let userId = null;
let ensureSessionPromise = null;
let ensureSessionPromiseMode = null;
let lastMagicLinkSentAt = 0;
let authRecoveryState = null;

export function isAnonymousUser(user) {
  return Boolean(
    user?.is_anonymous ||
    user?.app_metadata?.provider === "anon" ||
    user?.app_metadata?.provider === "anonymous"
  );
}

export function setAuthRecoveryState(state) {
  authRecoveryState = state;
  if (state?.needsReauth) userId = null;    // clear stale user id
}

export function popAuthRecoveryState() {
  const s = authRecoveryState;
  authRecoveryState = null;
  return s;
}

export async function sendReauthMagicLink(email) {
  const now = Date.now();

  if (now - lastMagicLinkSentAt < MAGIC_LINK_RESEND_COOLDOWN_MS) {
    return {
      ok: false,
      message:
        "A sign-in link was sent recently. Please check your inbox before sending again."
    };
  }

  const { error } = await client.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: AUTH_CALLBACK_URL
    }
  });

  lastMagicLinkSentAt = now;

  if (error) {
    return {
      ok: false,
      message: `Could not send sign-in link: ${error.message}`
    };
  }

  return {
    ok: true,
    message:
      "Your account link is stale. We sent a sign-in link to your email. Please click it, then try again."
  };
}

export async function refreshAndRecoverSession(currentSession = null, options = {}) {
  const { allowAnonymous = false } = options;
  const previousUser = currentSession?.user || null;

  try { await client.auth.signOut({ scope: "global" }); } catch (_) {}
  clearSupabaseAuthStorage();

  if (!previousUser || isAnonymousUser(previousUser)) {
    if (!allowAnonymous) return null;    // no auto-create anon unless explicitly allowed
    const anonSession = await createAnonymousSession();
    return { session: anonSession };
  }

  const email = previousUser.email;    // verified user: no auto-switch to anon recovery
  if (!email) {
    userId = null;
    return {
      needsReauth: true,
      message: "Your account session is stale. Please sign in again."
    };
  }

  const magic = await sendReauthMagicLink(email);
  if (magic?.ok !== true) {
    userId = null;
  }
  userId = null;
  return {
    needsReauth: true,
    message:
      magic.message || "Your account link is stale. Please sign in again."
  };
}

// Helper to normalize whatever shape createAnonymousSession() returns so it always return an object that has .user.id
export function normalizeSessionResult(sessionResult) {
  return (
    sessionResult?.data?.session ||
    sessionResult?.session ||
    sessionResult ||
    null
  );
}

// Helper to ensure session exists for daily save; reuse current session if present, but create one anon session if not
export async function ensureSessionForDailySave() {
  const initialRecovery = popAuthRecoveryState();

  if (initialRecovery?.needsReauth) {
    setStatus(
      `<span style="color:orange;">${initialRecovery.message}</span>`
    );
    return null;
  }

  const session = await ensureSession(false, { allowAnonymous: false });

  const recovery = popAuthRecoveryState();

  if (recovery?.needsReauth) {
    setStatus(
      `<span style="color:orange;">${recovery.message}</span>`
    );
    return null;
  }

  if (session?.user?.id) {
    userId = session.user.id;
    return session;
  }

  // No authenticated session exists but known user exists
  if (userId) {
    console.warn(
      "Daily save blocked: Known user exists but authenticated session is unavailable.",
      userId
    );

    setStatus(
      "<span style='color:orange;'> Your account session needs to be restored. Please restore your account and try again. </span>"
    );

    return null;
  }

  // No known account/session: a genuinely new guest user
  if (!createAnonSessionPromise) {
    createAnonSessionPromise = (async () => {
      const anonResult = await createAnonymousSession();
      const anonSession = normalizeSessionResult(anonResult);

      if (anonSession?.user?.id) {
        userId = anonSession.user.id;
      } else {
        console.warn(
          "Anonymous session response contained no user",
          anonResult
        );
      }

      return anonSession;
    })().finally(() => {
      createAnonSessionPromise = null;
    });
  }

  return createAnonSessionPromise;
}

// Helper to get existing user or create new anon user
export async function ensureSession(forceRefresh = false, options = {}) {
  const { allowAnonymous = false } = options;

  if (
    ensureSessionPromise &&
    !forceRefresh &&
    ensureSessionPromiseMode === allowAnonymous
  ) {
    return ensureSessionPromise;
  }

  const run = async () => {
    let session = null;
    let error = null;

    try {
      const result = await client.auth.getSession();
      session = result?.data?.session || null;
      error = result?.error || null;
    } catch (err) {
      error = err;
    }

    if (error) {
      if (isInvalidRefreshTokenError(error)) {
        console.warn(
          "Invalid refresh token detected, attempting recovery..."
        );

        const recovery = await refreshAndRecoverSession(session, {
          allowAnonymous,
        });

        if (recovery?.needsReauth) {
          setAuthRecoveryState({
            needsReauth: true,
            message:
              recovery.message ||
              "Your account link is stale. Please sign in again.",
          });
          return null;
        }

        const recoveredSession = recovery?.session || null;

        if (!recoveredSession?.user?.id) {
          userId = null;
          return null;
        }

        userId = recoveredSession.user.id;
        authRecoveryState = null;
        return recoveredSession;
      }

      console.warn(
        "Session retrieval failed:",
        error.message || error
      );

      return null;
    }

    // A session returned by getSession() is sufficient for normal use. Do not call getUser() here just to validate it
    // because a transient getUser/network failure should not destroy an otherwise usable session.
    if (session?.user?.id) {
      userId = session.user.id;
      authRecoveryState = null;
      return session;
    }

    if (!allowAnonymous) {  // if genuinely no current session
      return null;
    }

    const anonResult = await createAnonymousSession();
    const anonSession = normalizeSessionResult(anonResult);

    if (!anonSession?.user?.id) {
      userId = null;
      return null;
    }

    userId = anonSession.user.id;
    authRecoveryState = null;
    return anonSession;
  };

  ensureSessionPromiseMode = allowAnonymous;

  ensureSessionPromise = run().finally(() => {
    ensureSessionPromise = null;
    ensureSessionPromiseMode = null;
  });

  return ensureSessionPromise;
}

export async function upsertWithSessionRecovery({
  rows = [],
  table = "daily_forecasts",
  onConflict = "id",
  retries = 2,
  allowAnonymous = false
}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { data: [], error: null };
  }

  const baseRows = rows.map((r) => {    // lways inject user_id only from active Supabase session or skip if allowAnonymous
    const { user_id, ...rest } = r;    // strip any previous user_id
    return rest;
  });

  let activeUserId = null;

  for (let attempt = 0; attempt < retries; attempt++) {
    const session = await ensureSession(attempt > 0, { allowAnonymous });

    const recoveryState = popAuthRecoveryState();
    if (recoveryState?.needsReauth) {
      if (!allowAnonymous) userId = null;
      return { data: null, error: new Error(recoveryState.message || "Reauthentication required.") };
    }

    activeUserId = session?.user?.id;

    if (!allowAnonymous && !activeUserId) {
      return { data: null, error: new Error("No active user session yet.") };
    }

    if (!allowAnonymous) {
      userId = activeUserId;    // keep global cache in sync
    }

    const rowsWithUser = allowAnonymous
      ? baseRows
      : baseRows.map((r) => ({ ...r, user_id: activeUserId }));

    const { data, error } = await client
      .from(table)
      .upsert(rowsWithUser, { onConflict })
      .select();

    if (!error) {
      return { data, error: null, userId: activeUserId };
    }

    if (error.code !== "23503" || attempt >= retries - 1) {    // retry only for FK/session-related mismatch
      return { data: null, error };
    }

    const recoveredSession = await ensureSession(true, { allowAnonymous });
    const recoveryOnRetry = popAuthRecoveryState();
    if (recoveryOnRetry?.needsReauth) {
      if (!allowAnonymous) userId = null;
      return { data: null, error: new Error(recoveryOnRetry.message || "Reauthentication required.") };
    }

    const recoveredUserId = recoveredSession?.user?.id;
    if (!allowAnonymous && !recoveredUserId) {
      return { data: null, error: new Error("Session recovery failed. Please sign in again.") };
    }

    if (!allowAnonymous) {    // continue loop with recovered session, next attempt will re-inject new user_id
      userId = recoveredUserId;
    }
  }

  return { data: null, error: new Error("Save failed after retries.") };
}

export async function handleAuthCallbackFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const hasCallback =
    params.has("code") || params.has("token_hash") || params.has("type");

  if (!hasCallback) return;

  const { error } = await client.auth.getSessionFromUrl({ storeSession: true });
  if (error) {
    console.error("Auth callback failed:", error.message);
  }
}

export async function loadUserScopedDataOrEmpty(queryBuilder) {
  const session = await ensureSession();
  if (!session?.user?.id) return [];
  userId = session.user.id;
  return queryBuilder().eq("user_id", userId);
}

// Predict if current submit will reach daily streak threshold
async function checkIncrementDailyStreak(payload, forecastDate, explicitUserId = null) {
  const uid = explicitUserId || userId;
  if (!uid) return { ok: false, reason: 'NO_USER_ID' };

  const newHighCityIds = new Set(
    payload
      .filter((p) =>
        p.date === forecastDate &&
        p.high !== null &&
        p.high !== undefined &&
        Number.isFinite(Number(p.high))
      )
      .map((p) => Number(p.city_id))
  );

  if (newHighCityIds.size === 0) {
    return { ok: false, reason: 'NO_HIGHS_IN_PAYLOAD' };
  }

  const { data: existing, error: existErr } = await client
    .from('daily_forecasts')
    .select('city_id')
    .eq('user_id', uid)
    .eq('date', forecastDate)
    .not('high', 'is', null);

  if (existErr) {
    return { ok: false, reason: 'FETCH_EXISTING_FAILED', error: existErr.message };
  }

  const existingSet = new Set((existing || []).map((r) => Number(r.city_id)));
  const countBefore = existingSet.size;
  const countAfter = new Set([...existingSet, ...newHighCityIds]).size;

  if (countBefore >= CITY_STREAK_THRESHOLD) {
    return { ok: false, reason: 'ALREADY_REACHED_THRESHOLD', countBefore, countAfter };
  }

  if (countAfter < CITY_STREAK_THRESHOLD) {
    return { ok: false, reason: 'RESULT_STILL_UNDER_THRESHOLD', countBefore, countAfter };
  }

  const { data: stats, error: statsErr } = await client
    .from("user_stats")
    .select("current_streak, last_streak_date")
    .eq("user_id", uid)
    .maybeSingle();

  if (statsErr) {
    return { ok: false, reason: 'FETCH_STATS_FAILED', error: statsErr.message };
  } 
  if (  // make the preview reject older dates & agree with actual award function
    stats?.last_streak_date &&
    forecastDate <= stats.last_streak_date
  ) {
    return {
      ok: false,
      reason: "ALREADY_AWARDED",
      countBefore,
      countAfter,
    };
  }
  const previousDay = new Date(`${forecastDate}T00:00:00Z`);
  previousDay.setUTCDate(previousDay.getUTCDate() - 1);  
  const yesterdayYMD = previousDay.toISOString().slice(0, 10);
  
  const nextStreak =
    stats?.last_streak_date === yesterdayYMD
      ? Number(stats?.current_streak || 0) + 1
      : 1;

  return {
    ok: true,
    reason: "STREAK_WOULD_INCREMENT",
    countBefore,
    countAfter,
    nextStreak,
  };
}

// Update user's current aura & streak
async function incrementDailyStreak(
  client,
  userId,
  forecastDate = null
) {
  if (!client || typeof client.from !== "function") {
    return {
      ok: false,
      reason: "NO_CLIENT",
      error: "Invalid Supabase client.",
    };
  }

  if (!userId || !forecastDate) {
    return {
      ok: false,
      reason: "INVALID_ARGUMENTS",
      error: "Missing user or forecast date.",
    };
  }

  const toYMD = (value) => {
    if (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return null;
    }
    const date = new Date(`${value}T00:00:00Z`);

    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
      ? value
      : null;
  };

  const targetYMD = toYMD(forecastDate);
  if (!targetYMD) {
    return {
      ok: false,
      reason: "INVALID_DATE",
      error: "Expected YYYY-MM-DD.",
    };
  }

  try {
    const statsRes = await client
      .from("user_stats")
      .select(
        "current_streak, record_streak, aura, last_streak_date"
      )
      .eq("user_id", userId)
      .maybeSingle();

    if (statsRes.error) {
      return {
        ok: false,
        reason: "FETCH_STATS_ERROR",
        error: statsRes.error,
      };
    }

    if (!statsRes.data) {
      return {
        ok: false,
        reason: "NO_STATS",
        error: "User stats row not found.",
      };
    }

    const stats = statsRes.data;
    const currentStreak = Number(stats.current_streak || 0);
    const recordStreak = Number(stats.record_streak || 0);
    const currentAura = Number(stats.aura || 0);
    const lastAwardDate = stats.last_streak_date;

    if (lastAwardDate && targetYMD <= lastAwardDate) {  // never reward a date twice or reward older dates
      return {
        ok: false,
        reason: "NO_CHANGE_ALREADY_REWARDED_FOR_DATE",
        message: "Streak unchanged: this date is already rewarded or older.",
        data: {
          current_streak: currentStreak,
          record_streak: recordStreak,
          aura: currentAura,
        },
      };
    }

    const lazyRes = await client  // saved Lazy Forecast disqualifies the date for streak growth
      .from("daily_forecasts")
      .select("id")
      .eq("user_id", userId)
      .eq("date", targetYMD)
      .eq("lazy_used", true)
      .limit(1);

    if (lazyRes.error) {
      return {
        ok: false,
        reason: "FETCH_LAZY_ERROR",
        error: lazyRes.error,
      };
    }

    if (lazyRes.data?.length) {
      return {
        ok: false,
        reason: "NO_CHANGE",
        message: "Lazy Forecast saved. No streak increase.",
        data: {
          current_streak: currentStreak,
          record_streak: recordStreak,
          aura: currentAura,
        },
      };
    }

    const sameDayRes = await client  // Every date needs 3 distinct cities with High forecasts
      .from("daily_forecasts")
      .select("city_id")
      .eq("user_id", userId)
      .eq("date", targetYMD)
      .not("high", "is", null);

    if (sameDayRes.error) {
      return {
        ok: false,
        reason: "COUNT_SAME_DAY_FORECASTS_ERROR",
        error: sameDayRes.error,
      };
    }

    const cityCount = new Set(
      (sameDayRes.data || []).map((row) => row.city_id)
    ).size;

    if (cityCount < CITY_STREAK_THRESHOLD) {
      return {
        ok: false,
        reason: "WAITING_FOR_THIRD_FORECAST",
        message: `No streak change: ${cityCount} of 3 cities forecast.`,
        data: {
          current_streak: currentStreak,
          record_streak: recordStreak,
          aura: currentAura,
        },
      };
    }

    const previousDay = new Date(  // compare against the last awarded date, not the last date on which any forecast occurred
      `${targetYMD}T00:00:00Z`
    );
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const yesterdayYMD = previousDay.toISOString().slice(0, 10);
    const extendsStreak = lastAwardDate === yesterdayYMD;

    const nextStreak = extendsStreak
      ? currentStreak + 1
      : 1;

    const nextRecord = Math.max(
      recordStreak,
      nextStreak
    );

    const nextAura = Math.min(
      currentAura + 1,
      50
    );

    const { error: updateError } = await client
      .from("user_stats")
      .update({
        current_streak: nextStreak,
        record_streak: nextRecord,
        aura: nextAura,
        last_streak_date: targetYMD,
      })
      .eq("user_id", userId);

    if (updateError) {
      return {
        ok: false,
        reason: "UPDATE_STATS_ERROR",
        error: updateError,
      };
    }
    const auraGained = nextAura - currentAura;

    return {
      ok: true,
      reason: extendsStreak
        ? "INCREMENT"
        : lastAwardDate
          ? "RESET"
          : "INIT",
      message: extendsStreak
        ? `Streak grew to ${nextStreak}! Aura +${auraGained}.`
        : `Streak started at ${nextStreak}! Aura +${auraGained}.`,
      data: {
        current_streak: nextStreak,
        record_streak: nextRecord,
        aura: nextAura,
        selected_forecast_date: targetYMD,
        previous_award_date: lastAwardDate,
      },
    };
  } catch (err) {
    return {
      ok: false,
      reason: "EXCEPTION",
      error: err,
    };
  }
}

function isPromptDue(currentStreak, lastPromptedAtIso) {
  if (currentStreak < BACKUP_EMAIL_STREAK) return false;
  if (!lastPromptedAtIso) return true;

  const last = Date.parse(lastPromptedAtIso);
  if (Number.isNaN(last)) return true;

  return Date.now() - last >= BACKUP_EMAIL_INTERVAL_MS;
}

async function markBackupEmailPrompt() {
  const nowIso = new Date().toISOString();
  const { error } = await client.auth.updateUser({
    data: { backup_email_prompted_at: nowIso }
  });
  if (error) {
    console.error("Could not save prompt timestamp:", error.message);
  }
  return nowIso;
}

// Helper to auto switch date selector to tomorrow after last city cutoff time
function applyNoonAutoSelect() {
  const forecastDaySelect = document.getElementById("forecastDay");
  if (!forecastDaySelect) return false;

  const todayPT = getPTTodayYmd();
  const wasLockedForDay = forecastDaySelect.dataset.userSet === "1";
  const lockedDate = forecastDaySelect.dataset.userSetDate;

  const dayChanged = todayPT !== lastPTDateForUi;
  lastPTDateForUi = todayPT;

  if (wasLockedForDay && lockedDate !== todayPT) {    // reset user today selection lock when PT date advances
    delete forecastDaySelect.dataset.userSet;
    delete forecastDaySelect.dataset.userSetDate;
  }

  if (forecastDaySelect.dataset.userSet === "1") {
    forecastDaySelect.value = "today";
    return dayChanged;
  }

  const desired = shouldAutoUseTomorrowPT() ? "tomorrow" : "today";
  const changed = forecastDaySelect.value !== desired;

  if (changed) {
    forecastDaySelect.value = desired;
  }

  return changed || dayChanged;
}

function refreshForecastDayOptions() {
  const forecastDaySelect = document.getElementById("forecastDay");
  if (!forecastDaySelect) return;

  const todayOption = forecastDaySelect.querySelector('option[value="today"]');
  const tomorrowOption = forecastDaySelect.querySelector('option[value="tomorrow"]');
  if (!todayOption || !tomorrowOption) return;

  todayOption.textContent = "Today";
  tomorrowOption.textContent = "Tomorrow";
}

// Return today's wall-date in PT as YYYY-MM-DD, no parsing/local timezone drift
function getPTTodayYmd(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE_PT,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(date)
    .filter((p) => p.type !== "literal")
    .reduce((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});

  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Add whole days to a YYYY-MM-DD and return YYYY-MM-DD
function addDaysYmd(ymd, delta = 0) {
  const [y, m, d] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

// Return 11 during standard time and 12 during daylight time
function getDailyCutoffHour(timeZone, date = new Date()) {
  const tzName = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "short",
  }).formatToParts(date)
    .find((p) => p.type === "timeZoneName")?.value || "";

  return tzName.endsWith("DT") ? 12 : 11;
}

const dailyCutoffLabel = document.getElementById("dailyCutoffLabel");
if (dailyCutoffLabel) { dailyCutoffLabel.textContent = getDailyCutoffHour(TIMEZONE_PT) === 12 ? "noon" : "11 AM"; }

// Determine PT autoswitch for date selector default
function shouldAutoUseTomorrowPT() {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIMEZONE_PT,
      hour: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date())
      .find((p) => p.type === "hour").value
  );
  return hour >= getDailyCutoffHour(TIMEZONE_PT);
}

function getDailyForecastDateISO(dayChoice = "today") {
  const today = getPTTodayYmd(new Date());
  return addDaysYmd(today, dayChoice === "tomorrow" ? 1 : 0);
}

function formatDisplayDate(ymd) {
  if (!ymd) return "";

  const [year, month, day] = ymd.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));  // use a safe UTC noon for locale formatting

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE_PT,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date).reduce((acc, p) => {
    if (p.type === "day") acc.day = p.value;
    if (p.type === "month") acc.month = p.value.replace(/\.$/, "");  // remove optional trailing dot in some locales
    if (p.type === "year") acc.year = p.value;
    return acc;
  }, {});
  return `${parts.day} ${MONTH_ABBR[month - 1]} ${parts.year}`;
}

// Update current date label on daily page
function updateCurrentDate() {
  const dateDisplay = document.getElementById("currentDate");
  const forecastDaySelect = document.getElementById("forecastDay");
  if (!dateDisplay || !forecastDaySelect) return;

  refreshForecastDayOptions();
  const selected = forecastDaySelect.value || (shouldAutoUseTomorrowPT() ? "tomorrow" : "today");
  const iso = getDailyForecastDateISO(selected);
  dateDisplay.textContent = formatDisplayDate(iso);
}

function getDatePartsInTZ(timeZone, date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    })
      .formatToParts(date)
      .filter((x) => x.type !== "literal")
      .map((x) => [x.type, x.value])
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second)
  };
}

function toWallClockDate(timeZone, date = new Date()) {
  const p = getDatePartsInTZ(timeZone, date);
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second));    // date object whose UTC fields represent local wall-clock in timeZone
}

function getTzDate(timeZone, date = new Date()) {
  return toWallClockDate(timeZone, date);
}

function formatMonthDayInTZ(date, timeZone) {
  const p = getDatePartsInTZ(timeZone, date);
  return `${MONTH_ABBR[p.month - 1]} ${p.day}, ${p.year}`;
}

function toYMD(d) {
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

function getCityLocalDateISO(tz, offsetDays = 0) {
  const d = getTzDate(tz);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return toYMD(d);
}

function getETNow() {
  return getTzDate(TIMEZONE_ET);
}

function getPTNow() {
  return getTzDate(TIMEZONE_PT);
}

function getETGameDateISO(useTomorrow = false) {
  const etNow = getETNow();
  const gameDate = new Date(etNow.getTime());
  if (useTomorrow) {
    gameDate.setUTCDate(gameDate.getUTCDate() + 1);
  }
  return toYMD(gameDate);
}

function getHourlyCutoff(etNow, hourValue) {
  const cutoff = new Date(etNow.getTime());
  const wholeHour = Math.floor(hourValue);
  const minuteMark = Number.isInteger(hourValue) ? 0 : 30;

  cutoff.setUTCHours(wholeHour, minuteMark, 0, 0);
  cutoff.setUTCMinutes(cutoff.getUTCMinutes() - 60);

  return cutoff;
}

function isPastCutoffForHour(etNow, useTomorrow, hourValue) {
  if (useTomorrow) return false;
  return etNow >= getHourlyCutoff(etNow, hourValue);
}

// Fixed hourly forecast date switch at last hourly using actual PT wall-clock hour
function getHourlyGameDate() {
  const ptParts = getDatePartsInTZ(TIMEZONE_PT);
  const etParts = getDatePartsInTZ(TIMEZONE_ET);
  const etNow = new Date(
    Date.UTC(
      etParts.year, etParts.month - 1, etParts.day,
      etParts.hour, etParts.minute, etParts.second
    )
  );

  const useTomorrow = ptParts.hour >= HOURLY_GAME_SWITCH_HOUR;
  const gameDateObj = new Date(
    Date.UTC(ptParts.year, ptParts.month - 1, ptParts.day, 12)
  );

  if (useTomorrow) {
    gameDateObj.setUTCDate(gameDateObj.getUTCDate() + 1);
  }

  const gameDate = toYMD(gameDateObj);
  const gameDateLabel =
    `${MONTH_ABBR[gameDateObj.getUTCMonth()]} ` +
    `${gameDateObj.getUTCDate()}, ${gameDateObj.getUTCFullYear()}`;
  return { etNow, useTomorrow, gameDate, gameDateLabel };
}

function updateHourlyButton() {
  const hourlySaveBtn = document.querySelector('#hourlySaveBtn, #saveHourlyForecastBtn, #saveHourlyBtn, [data-hourly-save]');

  if (!hourlySaveBtn) return;

  const anySelected =
    document.querySelector(".hour-option.selected") !== null ||
    document.querySelector("[data-hour-index].selected") !== null ||
    document.querySelector("#hourSelector .selected") !== null;

  if (anySelected) {
    hourlySaveBtn.textContent = "💾 Save Forecasts";
    hourlySaveBtn.disabled = false;
  } else {
    hourlySaveBtn.textContent = "Choose an Hour";
    hourlySaveBtn.disabled = true;
  }
}

function updateHourlyCurrentDate() {
  const el = document.getElementById('currentHourlyDate');
  if (!el) return getHourlyGameDate().gameDate;

  const state = getHourlyGameDate();
  el.textContent = `Forecast date: ${state.gameDateLabel}`;
  return state.gameDate;
}

let lastPTDate = getPTTodayYmd();
let midnightTimer;

function syncIfPTDateChanged() {
  const today = getPTTodayYmd();
  if (today === lastPTDate) return false;
  lastPTDate = today;
  syncDailyDateUI(true);
  buildDailyGrid();
  return true;
}

function scheduleNextPTMidnight() {
  clearTimeout(midnightTimer);

  const nowPT = getPTNow();    // date whose UTC fields represent PT wall clock
  const y = nowPT.getUTCFullYear();
  const mo = nowPT.getUTCMonth();    // 0-based
  const d = nowPT.getUTCDate();

  const nextMidnightUtcMs = Date.UTC(y, mo, d + 1, 0, 0, 0);
  const nowPTMs = Date.UTC(
    y,
    mo,
    d,
    nowPT.getUTCHours(),
    nowPT.getUTCMinutes(),
    nowPT.getUTCSeconds(),
    nowPT.getUTCMilliseconds()
  );

  let ms = nextMidnightUtcMs - nowPTMs;
  if (!Number.isFinite(ms) || ms < 0) ms = 0;

  midnightTimer = setTimeout(() => {
    syncIfPTDateChanged();
    scheduleNextPTMidnight();
  }, ms + 250);
}

function initDateRolloverWatcher() {
  syncIfPTDateChanged();
  scheduleNextPTMidnight();

  const quickSync = () => syncIfPTDateChanged();    // lightweight fallback in case of sleep, clock change, or tab hidden-resume
  document.addEventListener('visibilitychange', () => { if (!document.hidden) quickSync(); });
  window.addEventListener('focus', quickSync);
}
const rollCheck = () => {
  const d = getPTTodayYmd();
  if (d !== lastPTDate) {
    lastPTDate = d;
    syncDailyDateUI(true);    // keep date selector label behavior consistent
  }
};

function getStationDisplay(city) {
  const raw = String(city?.station || '').trim().toUpperCase();
  if (!raw) return '';
  return raw.startsWith("K") ? raw : `K${raw}`;
}

async function queryOrThrow(promise, label) {
  try {
    const { data, error } = await promise;
    if (error) throw new Error(`${label} failed: ${error.message}`);
    return data || [];
  } catch (err) {
    console.error(err);
    throw new Error(`${label} failed: ${err.message || err}`);
  }
}

async function loadForecastData({
  date = getDailyForecastDateISO("today"),
  userIdValue = userId,
  includeActuals = false,
  includeGuesses = true,
  table = "daily_forecasts",
  clientInstance = client
} = {}) {
  if (!clientInstance?.from) throw new Error("Supabase client is missing");
  if (!userIdValue) return { actuals: [], guesses: [] };

  const targetDate = date;
  const [actuals, guesses] = await Promise.all([
    includeActuals ? queryOrThrow(clientInstance.from("daily_actuals").select("*").eq("date", targetDate), "Load actuals") : Promise.resolve([]),
    includeGuesses ? queryOrThrow(
      clientInstance.from(table).select("*").eq("user_id", userIdValue).eq("date", targetDate),
      "Load forecasts"
    ) : Promise.resolve([])
  ]);

  return { actuals, guesses };
}

async function loadCities() {
  const statusEl = document.getElementById('status');

  const { data, error } = await client
    .from('cities')
    .select('id, name, station, timezone_id, timezones(name)')
    .order('timezone_id', { ascending: false });

  if (error || !data) {
    if (statusEl) statusEl.innerHTML =
      '<span style="color:red;"> Failed to load cities </span>';
    return;
  }
  
  cities = data.map(d => ({ ...d, id: Number(d.id), timezone: d.timezones?.name || d.timezone || "UTC" }));    // ensure numeric id and consistent timezone field
  updateCurrentDate();
  await buildDailyGrid();
  syncLazyButtonState();

  if (isHourlyPage) {
    hourlyCurrentDateKey = updateHourlyCurrentDate();
  }
}

async function buildDailyGrid() {
  const grid = document.getElementById("dailyGrid");
  const forecastDaySelect = document.getElementById("forecastDay");
  if (!grid || !forecastDaySelect) return;

  updateCurrentDate();
  grid.textContent = "Loading cities...";
  const forecastDay = forecastDaySelect.value || "today";
  const forecastDate = getDailyForecastDateISO(forecastDay);
  const showYesterday = forecastDay === "today";

  let actuals = [];
  let guesses = [];
  const cityYesterdayById = new Map();

  if (showYesterday) {
    cities.forEach((city) => {
      const tz = city.timezone || "UTC";
      const yesterday = getCityLocalDateISO(tz, -1);
      cityYesterdayById.set(Number(city.id), yesterday);
    });
  }

  const yesterdayDateList = [...new Set(Array.from(cityYesterdayById.values()))];

  if (showYesterday && yesterdayDateList.length > 0) {    // yesterday actuals are public, no user required
    try {
      const { data: yRows, error: yErr } = await client
        .from("daily_actuals")
        .select("city_id,date,high,low")
        .in("date", yesterdayDateList);

      if (yErr) {
        console.warn("Could not load yesterday actuals:", yErr);
      } else {
        actuals = yRows || [];
      }
    } catch (yErr) {
      console.warn("Yesterday actuals fetch failed:", yErr);
      actuals = [];
    }
  }

  if (userId) {    // keep forecasts user-scoped
    try {
      const result = await loadForecastData({
        date: forecastDate,
        userIdValue: userId,
        includeActuals: false,
        table: "daily_forecasts",
      });
      guesses = result?.guesses || [];
    } catch (fErr) {
      console.warn("Forecasts load failed:", fErr);
      guesses = [];
    }
  }

  grid.innerHTML = "";
  if (!Array.isArray(cities) || cities.length === 0) {
    grid.innerHTML = "<p>No cities found</p>";
    return;
  }

  const keyFor = (cityId, date) => `${Number(cityId)}_${String(date)}`;

  const actualsByCityDate = new Map();
  for (const row of actuals || []) {
    actualsByCityDate.set(keyFor(row.city_id, row.date), row);
  }

  const guessesByCityDate = new Map();
  for (const g of guesses || []) {
    const key = keyFor(Number(g.city_id), g.date);
    guessesByCityDate.set(key, g);
  }

  const hasSavedForecasts = guessesByCityDate.size > 0;
  const lazyBtn = document.getElementById("lazyForecastBtn");
  if (lazyBtn) {
    lazyBtn.dataset.hasSavedForecasts = String(hasSavedForecasts);
  }
  if (hasSavedForecasts) {
    lazyModeActive = false;
    toggleLazyBadge(false);
  }  // ensure Lazy Forecast button stays disabled & badge stays hidden once a forecast exists for the selected day

  const PTNow = getPTNow();
  const PTCutoff = new Date(PTNow);
  PTCutoff.setUTCHours(getDailyCutoffHour(TIMEZONE_PT), 0, 0, 0);

  const formatYesterdayValue = (v) =>
    v === undefined || v === null ? null : `${v}°`;

  const formatForecastValue = (v) =>
    v === undefined || v === null ? "—" : `${v}°`;

  const buildYesterdayText = (high, low) => {
    const hasHigh = high !== undefined && high !== null;
    const hasLow = low !== undefined && low !== null;

    if (!hasHigh && !hasLow) return "Pending";

    const hText = hasHigh ? formatYesterdayValue(high) : "—";
    const lText = hasLow ? formatYesterdayValue(low) : "—";

    return `H ${hText} / L ${lText}`;
  };

  for (const city of cities) {
    const stationDisplay = getStationDisplay(city);
    const cityEmoji = CITY_EMOJIS[city.name];
    const stationUrl = stationDisplay ? `https://www.weather.gov/wrh/timeseries?site=${encodeURIComponent(stationDisplay)}`: "";
    const cityTz = city.timezone;
    const targetDate = forecastDate;

    const cityYesterday =
      cityYesterdayById.get(Number(city.id)) || getCityLocalDateISO(cityTz, -1);

    const cityYesterdayActual = showYesterday
      ? actualsByCityDate.get(keyFor(city.id, cityYesterday))
      : null;

    const yesterdayLabel = showYesterday
      ? buildYesterdayText(cityYesterdayActual?.high, cityYesterdayActual?.low)
      : "";

    const prevGuess = guessesByCityDate.get(keyFor(city.id, targetDate)) || {};
    const cityHasSavedForecast =
      prevGuess &&
      (prevGuess.high !== undefined || prevGuess.low !== undefined);

    const localNow = new Date();
    const parts = new Intl.DateTimeFormat("en-US", {  // compute current date & hour in city
      timeZone: cityTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(localNow).reduce((acc, p) => {
      if (p.type !== "literal") acc[p.type] = p.value;
      return acc;
    }, {});
    
    const cityDate = `${parts.year}-${parts.month}-${parts.day}`;
    const cityHour = Number(parts.hour);

    const isPastCutoff = forecastDay === "today" &&  // lock all cities for today when past PT cutoff
      (
        PTNow >= PTCutoff ||
        forecastDate < cityDate ||
        (forecastDate === cityDate &&
          cityHour >= getDailyCutoffHour(cityTz))  // lock city if selected date is earlier than current date
      );
    const forecastText = cityHasSavedForecast
      ? `My current forecast: H ${formatForecastValue(prevGuess.high)} / L ${formatForecastValue(prevGuess.low)}`
      : "Awaiting my forecast";
    
    const forecastHtml = `<small>${forecastText}</small>`;

    try {
      const card = document.createElement("div");
      card.className = "city-card";
      card.classList.toggle("expanded", allCardsExpanded);
      card.classList.toggle("collapsed", !allCardsExpanded);

      card.innerHTML = `
        <div class="city-card-header">
          <span class="city-title">${city.name} ${cityEmoji}</span>
        
          ${stationUrl ? `
            <span class="station-wrapper">(<a
              class="station-link"
              href="${stationUrl}"
              target="_blank"
              rel="noopener noreferrer"
              onclick="event.stopPropagation()"
            >${stationDisplay.replace(/^K/, "")}</a>)</span>
          ` : ""}
        </div>
        <div class="city-card-content">
          ${showYesterday ? `<p><small>Yesterday: ${yesterdayLabel}</small></p>` : ""}
          <p class="forecast-line">${forecastHtml}</p>

          <label>High Temp °F:
            <input type="number"
              class="daily-high"
              data-city-id="${Number(city.id)}"
              value="${prevGuess.high ?? ""}"
              min="-25"
              max="125"
              ${isPastCutoff ? "disabled" : ""}>
          </label>

          <label>Low Temp °F:
            <input type="number"
              class="daily-low"
              data-city-id="${Number(city.id)}"
              value="${prevGuess.low ?? ""}"
              min="-50"
              max="100"
              ${isPastCutoff ? "disabled" : ""}>
          </label>

          ${isPastCutoff
            ? `<small style="color:#e74c3c; display:block; margin-top:0.5rem;">
                 Past cutoff (${getDailyCutoffHour(cityTz) === 11 ? "11 AM" : "noon"} local)
               </small>`
            : ""}
        </div>
      `;

      grid.appendChild(card);
    } catch (err) {
      console.error("Failed to build city card for", city, err);

      const fallback = document.createElement("div");
      fallback.className = "city-card";
      fallback.classList.toggle("expanded", allCardsExpanded);
      fallback.classList.toggle("collapsed", !allCardsExpanded);
      fallback.innerHTML = `<div class="city-card-header">${city.name}</div><div class="city-card-content"><small style="color:orange;"> Failed to render this city </small></div>`;
      grid.appendChild(fallback);
    }
  }
}

function setSelectedHourUI(selectedLabel) {
  const container = document.getElementById('hourSelector');
  if (!container) return;

  const boxes = container.querySelectorAll('.hour-box');
  boxes.forEach((box) => {
    const isMatch = box.dataset.hourLabel === String(selectedLabel);
    box.classList.toggle('selected', isMatch);
  });
}

function buildHourSelector() {
  const container = document.getElementById('hourSelector');
  if (!container) return;

  container.innerHTML = '';
  selectedHour = selectedHour || null;

  HOURLY_LABELS.forEach((label) => {
    const box = document.createElement('button');
    box.type = 'button';
    box.className = 'hour-box';
    box.dataset.hourLabel = label;
    box.textContent = label;

    if (selectedHour && selectedHour === label) {    // restore selected look if selector is rebuilt later
      box.classList.add('selected');
    }

    box.addEventListener('click', () => {
      selectedHour = label;
      setSelectedHourUI(label);    // robustly mark selected in deep blue
      buildHourlyGrid();
      updateHourlyButton();
    });

    container.appendChild(box);
  });

  setSelectedHourUI(selectedHour);  // initial sync
  updateHourlyButton();
}

async function buildHourlyGrid() {
  const grid = document.getElementById("hourlyGrid");
  if (!grid || !selectedHour) return;

  const hourlyState = getHourlyGameDate();
  const { guesses: hourlyGuesses = [] } = await loadForecastData({
    date: hourlyState.gameDate,
    userIdValue: userId,
    includeActuals: false,
    table: "hourly_forecasts",
  });

  const etNow = hourlyState.etNow;
  const useTomorrow = hourlyState.useTomorrow;
  const selectedForecastDate = hourlyState.gameDate;

  const hourNum = convertHourLabel(selectedHour);
  const showSixHrHigh = Number.isFinite(hourNum);
  const sixHrHourNum = showSixHrHigh ? hourNum + 0.5 : null;

  grid.innerHTML = "";

  cities.forEach((city) => {
    const localLabel = convertETToCityHourLabel(hourNum, city.timezone || "UTC");
    const isPastCutoff = isPastCutoffForHour(etNow, useTomorrow, hourNum);

    const prevGuess = hourlyGuesses.find(
      (g) =>
        Number(g.city_id) === Number(city.id) &&
        Number(g.hour) === hourNum &&
        String(g.date) === selectedForecastDate
    );

    const prev6HrGuess =
      sixHrHourNum !== null
        ? hourlyGuesses.find(
            (g) =>
              Number(g.city_id) === Number(city.id) &&
              Number(g.hour) === sixHrHourNum &&
              String(g.date) === selectedForecastDate
          )
        : null;

    const latestTempsUrl = getObsUrl(city);
    const latestTempsHtml = latestTempsUrl
      ? `<a href="${latestTempsUrl}" target="_blank" rel="noopener noreferrer">Latest temps</a>`
      : `Latest temps unavailable`;

    const card = document.createElement("div");
    card.className = "city-card expanded";
    card.dataset.cityId = city.id;

    card.innerHTML = `
      <div class="city-card-header">${city.name}</div>
      <div class="city-card-content">
        <label>
          Temp °F at ${localLabel}:
          <input type="number"
            class="hourly-input"
            data-city-id="${city.id}"
            data-hour="${hourNum}"
            value="${prevGuess?.temp ?? ""}"
            min="-25"
            max="125"
            ${isPastCutoff ? "disabled" : ""}>
        </label>

        ${sixHrHourNum !== null ? `
          <label>
            6-hr High °F:
            <input type="number"
              class="hourly-input"
              data-city-id="${city.id}"
              data-hour="${sixHrHourNum}"
              value="${prev6HrGuess?.temp ?? ""}"
              min="-25"
              max="125"
              ${isPastCutoff ? "disabled" : ""}>
          </label>
        ` : ""}

        ${isPastCutoff ? '<small style="color:#e74c3c;">Past cutoff</small>' : ""}
        <small class="latest-temps-caption">${latestTempsHtml}</small>
      </div>
    `;

    grid.appendChild(card);
  });

  updateHourlyButton();
}

function convertHourLabel(label) {
  const isDST = getDailyCutoffHour(TIMEZONE_PT) === 12;

  if (label === "11 AM" || label === "10 AM") {
    return isDST ? 14 : 13;
  }

  if (label === "5 PM" || label === "4 PM") {
    return isDST ? 20 : 19;
  }

  return NaN;
}

function getTimeZoneOffsetMs(timeZone, at = new Date()) {
  return getTzDate(timeZone, at).getTime() - at.getTime();  // return (fake UTC from local tz time) - (actual time)
}

function normalizeTimezone(tz) {
  const val = String(tz || "UTC").trim();
  return val || "UTC";
}

function convertETToCityHourLabel(etHour, cityTimezone) {
  const hourPart = Math.floor(etHour);
  const minutePart = Number.isInteger(etHour) ? 0 : 30;

  const etMarker = new Date(getETNow().getTime());  // ET wall-time anchor from existing fake UTC date
  etMarker.setUTCHours(hourPart, minutePart, 0, 0);

  const etOffsetMs = getTimeZoneOffsetMs("America/New_York", new Date());  // convert ET wall-time to actual UTC instant
  const instantForCity = new Date(etMarker.getTime() - etOffsetMs);

  const tz = normalizeTimezone(cityTimezone);
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    })
      .format(instantForCity)
      .replace(":00", "");
  } catch (err) {
    console.warn(`Invalid timezone "${tz}", falling back to UTC`, err);
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    })
      .format(instantForCity)
      .replace(":00", "");
  }
}

let allCardsExpanded = false;
function setAllCardsExpanded(expandAll) {  // apply card expansion globally
  const dailyGrid = document.getElementById("dailyGrid");
  if (!dailyGrid) return;

  const cards = dailyGrid.querySelectorAll(".city-card");
  if (!cards.length) {
    console.warn("[setAllCardsExpanded] .city-card not found in #dailyGrid");
    return;
  }

  cards.forEach((card) => {
    card.classList.toggle("expanded", expandAll);
    card.classList.toggle("collapsed", !expandAll);

    const details = card.querySelector(".city-card-details, .city-card-content, .city-card-body");
    if (details) details.hidden = !expandAll;
  });

  allCardsExpanded = expandAll;
}

// Click handler
document.addEventListener("click", (e) => {
  const header = e.target.closest(".city-card-header");
  if (!header) return;

  const dailyGrid = document.getElementById("dailyGrid");
  if (!dailyGrid || !dailyGrid.contains(header)) return;

  setAllCardsExpanded(!allCardsExpanded);
});

// Daily save handler
async function handleDailySubmit(e) {
  e.preventDefault();

  const session = await ensureSessionForDailySave();
  if (!session?.user?.id) {
    setStatus(
      "<span style='color:red;'> No active session yet. Your first daily save will create a guest session. </span>"
    );
    return;
  }

  userId = session.user.id;

  const forecastDaySelect = document.getElementById("forecastDay");
  if (!forecastDaySelect) return;

  const forecastDay = forecastDaySelect.value || "today";
  const forecastDate = getDailyForecastDateISO(forecastDay);

  const inputs = document.querySelectorAll(".daily-high, .daily-low");
  const rowsByCity = new Map();
  const lockedCityNames = new Set();
  let hasAnyInput = false;
  let hasAnyOpenInput = false;
  let hasInvalidNumber = false;

  const getCityName = (city, cityId) =>
    city?.name || city?.city || city?.label || `City ${cityId}`;

  inputs.forEach((input) => {
    input.style.borderColor = "";
    input.style.boxShadow = "";
    input.style.backgroundColor = "";
  });

  inputs.forEach((input) => {
    if (input.disabled) return;
    const raw = input.value.trim();
    if (raw === "") return;

    hasAnyInput = true;

    const cityId = Number(input.dataset.cityId);
    const numVal = Number(raw);

    if (!Number.isFinite(cityId) || !Number.isFinite(numVal)) {
      hasInvalidNumber = true;
      input.style.borderColor = "#dc2626";
      input.style.boxShadow = "0 0 0 1px #dc2626";
      input.style.backgroundColor = "#fef2f2";
      return;
    }

    const city = cities.find((c) => c.id === cityId);
    if (!city) return;

    let isLocked = false;
    if (forecastDay === "today") {
      const localNow = getTzDate(city.timezone || "UTC");
      const cutoff = new Date(localNow.getTime());
      cutoff.setUTCHours(getDailyCutoffHour(city.timezone || "UTC"), 0, 0, 0);
      if (localNow >= cutoff) {
        isLocked = true;
      }
    }

    if (isLocked) {
      lockedCityNames.add(getCityName(city, cityId));
      return;
    }

    const dateValue = forecastDate;
    let row = rowsByCity.get(cityId);
    if (!row) {
      row = {
        city_id: cityId,
        city: city.name,
        date: dateValue,
        _hasHigh: false,
        _hasLow: false,
      };
      rowsByCity.set(cityId, row);
    }

    if (input.classList.contains("daily-high")) {
      row.high = numVal;
      row._hasHigh = true;
    } else {
      row.low = numVal;
      row._hasLow = true;
    }

    hasAnyOpenInput = true;
  });

  if (hasInvalidNumber) {
    setStatus('<span style="color:red;"> Enter a valid number for all filled forecast fields </span>');
    return;
  }

  if (lockedCityNames.size > 0 && !hasAnyOpenInput) {
    setStatus('<span style="color:red;"> Cutoff passed for all cities today </span>');
    return;
  }

  if (!hasAnyInput) {
    setStatus('<span style="color:red;"> Enter at least 1 forecast before saving </span>');
    return;
  }

  const lowOnlyCities = [];
  rowsByCity.forEach((row) => {
    if (row._hasLow && !row._hasHigh) {
      const lowInput = document.querySelector(`.daily-low[data-city-id="${row.city_id}"]`);
      if (lowInput) {
        lowInput.style.borderColor = "#dc2626";
        lowInput.style.boxShadow = "0 0 0 1px #dc2626";
        lowInput.style.backgroundColor = "#fef2f2";
      }
      lowOnlyCities.push(row.city);
    }
  });

  if (lowOnlyCities.length) {
    setStatus(
      `<span style="color:red;"> A Low requires a High in the same city. Save High forecast for: ${lowOnlyCities.join(
        ", "
      )}</span>`
    );
    return;
  }

  const payload = [...rowsByCity.values()].map(
    ({ _hasHigh, _hasLow, ...row }) => ({
      ...row,
      lazy_used: false,
    })
  );

  if (!payload.length) {
    setStatus('<span style="color:red;"> Enter at least 1 forecast before saving </span>');
    return;
  }

  const attemptSave = async () => {
    const rowsToSave = payload.map((row) => ({  // set at save time, not when payload is first built
      ...row,
      lazy_used: Boolean(lazyUsed),
    }));
    
    const result = await upsertWithSessionRecovery({
      table: "daily_forecasts",
      rows: rowsToSave,
      onConflict: "user_id,city_id,date",
      allowAnonymous: false,
    });

    if (!result || result.error) {
      const errMsg = result?.error?.message ? `: ${result.error.message}` : "";
      console.error("Forecast save failed:", result?.error);
      setStatus(`<span style="color:red;"> Save failed ${errMsg}</span>`);
      return false;
    }

    const finalUserId = result.userId || session.user.id;
    if (finalUserId) userId = finalUserId;

    const lockedMsg = lockedCityNames.size > 0
      ? ` (Past cutoff: ${[...lockedCityNames].join(", ")})`
      : "";

    setStatus(
      `<span style="color:green;"> Saved ${payload.length} forecast${
        payload.length === 1 ? "" : "s"
      }! 🐰 ${lockedMsg}</span>`
    );
    await buildDailyGrid();

    const streakResult = lazyUsed
      ? {
          ok: false,
          reason: "NO_CHANGE",
          message: "Lazy Forecast saved. No streak increase.",
        }
      : await incrementDailyStreak(
          client,
          finalUserId,
          forecastDate
        );
    if (streakResult.ok) {
      setStatus(`<span style="color:#16a34a;">${streakResult.message}</span>`, true);
    } else if (
      streakResult.reason === "WAITING_FOR_THIRD_FORECAST" ||
      streakResult.reason === "NO_CHANGE_ALREADY_REWARDED_FOR_DATE" ||
      streakResult.reason === "NO_CHANGE"
    ) {
      setStatus(
        `<span style="color:#64748b;">${streakResult.message || "Streak unchanged"}</span>`,
        true
      );
    } else {
      console.warn("Daily streak increment write failed:", streakResult.error);
      setStatus(
        `<span style="color:orange;"> Saved, but streak update failed: ${streakResult.error?.message ||
          "Unknown error"}</span>`,
        true
      );
    }

    await promptAndSaveBackupEmail();
    lazyModeActive = false;  // only reset lazy state and clear pending pointers after a successful save
    lazyEdited = false;
    toggleLazyBadge(false);
    lazyUsed = false;
    lazyPendingContinuation = null;
    lazyPendingForecastDate = null;
    return true;
  };

  if (  // check lazy state before save attempt
    lazyModeActive &&
    !lazyEdited &&
    lazyPendingForecastDate === forecastDate &&
    !lazyPenaltyAppliedForDate.has(forecastDate)
  ) {
    lazyPendingContinuation = attemptSave;
    // modal's Continue handler adds forecastDate to lazyPenaltyAppliedForDate before invoking continuation, so it avoids prompting again for same day
    const modal = document.getElementById("lazyWarningModal");
    if (modal) {
      modal.classList.remove("hidden");
      modal.setAttribute("aria-hidden", "false");
    }
    return;
  }

  await attemptSave();
}

async function handleHourlySubmit(e) {
  e.preventDefault();

  const session = await ensureSession(false, { allowAnonymous: false });
  const recovery = popAuthRecoveryState();
  if (recovery?.needsReauth) {
    setStatus(`<span style="color:orange;">${recovery.message}</span>`);
    return;
  }
  if (!session?.user?.id) {
    setStatus('<span style="color:orange;"> Save a daily forecast to create your user session </span>');
    return;
  }
  userId = session.user.id;
  const status = document.getElementById("status");
  const cityRows = new Map();
  const payload = [];
  const invalidInputs = [];

  if (!selectedHour) {
    if (status) status.innerHTML = '<span style="color:red;"> Select an hour first </span>';
    return;
  }

  const clearInput = (input) => {
    if (!input) return;
    input.style.borderColor = "";
    input.style.boxShadow = "";
    input.style.backgroundColor = "";
  };

  const markInvalid = (input) => {
    if (!input) return;
    input.style.borderColor = "#dc2626";
    input.style.boxShadow = "0 0 0 1px #dc2626";
    input.style.backgroundColor = "#fef2f2";
  };

  document.querySelectorAll(".hourly-validation-msg").forEach(el => el.remove());
  document.querySelectorAll(".hourly-input").forEach(clearInput);

  const hourlyState = getHourlyGameDate();
  const etNow = hourlyState.etNow;
  const useTomorrow = hourlyState.useTomorrow;
  const selectedForecastDate = hourlyState.gameDate;
  const selectedHourNum = convertHourLabel(selectedHour);
  const showSixHrHigh = Number.isFinite(selectedHourNum);
  const selectedCutoff = getHourlyCutoff(etNow, selectedHourNum);
  const sixHrHourNum = showSixHrHigh ? selectedHourNum + 0.5 : null;

  if (!Number.isFinite(selectedHourNum)) {
    setStatus('<span style="color:red;"> Invalid hour selected </span>');
    return;
  }

  let blocked = false;
  const EPS = 1e-6;
  const sameHour = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < EPS;

  document.querySelectorAll(".hourly-input").forEach((input) => {
    if (input.disabled) return;

    const raw = String(input.value ?? "").trim();
    if (!raw) return;

    const cityId = Number(input.dataset.cityId);
    const inputHour = Number(input.dataset.hour);
    const city = cities.find((c) => c.id === cityId);
    const cityName = city?.name ?? `City ${cityId}`;
    const hourLabel = input.dataset.hourLabel ?? input.dataset.hour;

    const numVal = Number(raw);
    if (!Number.isFinite(numVal)) {
      invalidInputs.push(`${cityName} (${hourLabel})`);
      markInvalid(input);
      return;
    }

    if (!useTomorrow && etNow >= selectedCutoff) {
      blocked = true;
      return;
    }

    if (!city) return;

    const row = cityRows.get(cityId) || {
      cityName: city.name,
      cityId,
      hourlyVal: undefined,
      sixHrVal: undefined,
      sixHrInput: null
    };

    if (sameHour(inputHour, selectedHourNum)) row.hourlyVal = numVal;
    if (sameHour(inputHour, sixHrHourNum)) {
      row.sixHrVal = numVal;
      row.sixHrInput = input;
    }

    cityRows.set(cityId, row);

    payload.push({
      city_id: cityId,
      city: city.name,
      date: selectedForecastDate,
      hour: inputHour,
      temp: numVal
    });
  });

  if (invalidInputs.length) {
    setStatus('<span style="color:red;"> Invalid input(s), please enter numeric values </span>');
    return;
  }

  if (blocked) {
    setStatus('<span style="color:red;"> Cutoff passed for this hour </span>');
    return;
  }

  if (!payload.length) {
    setStatus('<span style="color:red;"> Enter at least 1 forecast </span>');
    return;
  }

  const validationMessages = [];

  cityRows.forEach((row) => {
    if (!row.sixHrInput) return;

    const cityCard = document.querySelector(`#hourlyGrid .city-card[data-city-id="${row.cityId}"]`);
    const msgHost = cityCard?.querySelector(".city-card-content");

    if (row.hourlyVal === undefined) {
      markInvalid(row.sixHrInput);
      validationMessages.push(`${row.cityName}: 6-hr high requires the hourly ${selectedHour} forecast`);
    } else if (row.sixHrVal < row.hourlyVal) {
      markInvalid(row.sixHrInput);
      validationMessages.push(
        `${row.cityName}: 6-hr high (${row.sixHrVal}°F) must be >= hourly temp (${row.hourlyVal}°F).`
      );
    }

    if (validationMessages.length && msgHost) {
      if (!msgHost.querySelector('.hourly-validation-msg')) {
        msgHost.insertAdjacentHTML(
          "beforeend",
          `<div class="hourly-validation-msg" style="color:#dc2626; margin-top:.4rem;"> Fix invalid 6-hr input </div>`
        );
      }
    }
  });

  if (validationMessages.length) {
    setStatus(`<span style="color:red;">${validationMessages.join("<br>")}</span>`);
    return;
  }

  const { error } = await upsertWithSessionRecovery({
    table: 'hourly_forecasts',
    rows: payload,
    onConflict: 'user_id,city_id,date,hour',
    allowAnonymous: false
  });

  if (error) {
    setStatus(`<span style="color:red;"> Save failed: ${error.message}</span>`);
  } else {
    setStatus(`<span style="color:green;"> Saved ${selectedHour} forecasts! 🐰 </span>`);
    await buildHourlyGrid();
  }
}

function initScoreBtn() {
  const scoreBtn = document.getElementById("scoreBtn");
  if (!scoreBtn) return;

  scoreBtn.addEventListener("click", () => {
    window.location.href = `score?mode=${isHourlyPage ? 'hourly' : 'daily'}`;
  });
}

function initBindings() {
  const forecastDaySelect = document.getElementById("forecastDay");
  if (forecastDaySelect) {
    forecastDaySelect.addEventListener("change", async () => {
      const value = forecastDaySelect.value;
      if (value === "today") {
        forecastDaySelect.dataset.userSet = "1";
        forecastDaySelect.dataset.userSetDate = getPTTodayYmd();
      } else {
        delete forecastDaySelect.dataset.userSet;
        delete forecastDaySelect.dataset.userSetDate;
      }

      updateCurrentDate();
      await buildDailyGrid();
      syncLazyButtonState();
    });
  }

  const dailyForm = document.getElementById("tempsForm");
  if (dailyForm) {
    dailyForm.addEventListener("submit", handleDailySubmit);
  }

  const hourlyForm = document.getElementById("hourlyForm");
  if (hourlyForm) {
    hourlyForm.addEventListener("submit", handleHourlySubmit);
  }

  initScoreBtn();
  initLazyForecastUI();
}

function syncLazyButtonState() {  // sync lazy button state with today & tomorrow auto-advance
  const forecastDay = document.getElementById("forecastDay")?.value || "today";
  const lazyBtn = document.getElementById("lazyForecastBtn");
  const hasSavedForecasts = lazyBtn?.dataset?.hasSavedForecasts === "true";
  const isToday = getDailyForecastDateISO(forecastDay) === getDailyForecastDateISO("today");
  const shouldEnable = isToday && !hasSavedForecasts;

  if (lazyBtn) {  // keep Lazy button enabled only when the selected date equals today’s date
    lazyBtn.disabled = !shouldEnable;
    lazyBtn.setAttribute("aria-disabled", String(!shouldEnable));
  }
}

function initLazyForecastUI() {
  const lazyBtn = document.getElementById("lazyForecastBtn");
  const lazyModal = document.getElementById("lazyWarningModal");
  if (!lazyModal) return;
  const lazySave = document.getElementById("lazyWarningSaveBtn");
  const lazyBack = document.getElementById("lazyWarningBackBtn");

  const closeModal = () => {
    lazyModal.classList.add("hidden");
    lazyModal.setAttribute("aria-hidden", "true");
  };

  const openModal = () => {
    lazyModal.classList.remove("hidden");
    lazyModal.setAttribute("aria-hidden", "false");
  };
  closeModal();
  syncLazyButtonState();

  document.addEventListener("input", (event) => {
    if (!lazyModeActive) return;
    const target = event.target;
    if (
      target &&
      (target.classList?.contains("daily-high") || target.classList?.contains("daily-low"))
    ) {
      markLazyEdited();
    }
  });

  lazyBtn?.addEventListener("click", async () => {
    lazyModeActive = false;
    lazyEdited = false;
    setStatus('<span style="color:#0ea5e9;"> Fetching Lazy Forecast… </span>');
    try {
      const lazyForecasts = await fetchLazyForecasts();

      document.querySelectorAll(".city-card").forEach((card) => {
        const titleEl = card.querySelector(".city-title");
        const cityName = titleEl?.textContent?.trim();
        if (!cityName) return;

        const forecast = lazyForecasts[cityName];
        if (!forecast) return;

        const highInput = card.querySelector(".daily-high:not([disabled])");
        const lowInput = card.querySelector(".daily-low:not([disabled])");

        if (highInput && Number.isFinite(forecast.high)) {
          highInput.value = forecast.high;
        }
        if (lowInput && Number.isFinite(forecast.low)) {
          lowInput.value = forecast.low;
        }
      });

      lazyModeActive = true;
      lazyEdited = false;
      const forecastDay = document.getElementById("forecastDay")?.value || "today";
      lazyPendingForecastDate = getDailyForecastDateISO(forecastDay);
      toggleLazyBadge(true);
      setStatus(
        '<span style="color:#16a34a;"> Auto-filled with latest NWS forecasts. Edit any field before save to avoid penalty. </span>'
      );
    } catch (err) {
      setStatus(
        `<span style="color:red;"> Lazy Forecast failed: ${String(err?.message || err)} </span>`
      );
    }
  });
  
  lazySave?.addEventListener("click", async () => {
    if (!(lazyPendingContinuation && lazyPendingForecastDate)) {
      closeModal();
      return;
    }
  
    const forecastDate = lazyPendingForecastDate;
    const continuation = lazyPendingContinuation;
  
    if (lazySave.disabled) return;  // prevent repeated clicks while the request runs
    lazySave.disabled = true;  
    closeModal();
  
    try {
      if (!lazyPenaltyAppliedForDate.has(forecastDate)) {  // only apply penalty if it has not already been applied to this date during current page session
        await applyLazyPenalty();  
        lazyPenaltyAppliedForDate.add(forecastDate);  // record success after RPC succeeds
      }
  
      lazyUsed = true;  // keep Lazy status for the upcoming forecast save
      markLazyEdited();  // prevent the same warning from appearing again  
      const saved = await continuation();
  
      if (!saved) {
        setStatus(
          '<span style="color:red;"> Lazy penalty applied, ' +
          'but the forecast did not save. Please try saving again. ' +
          'Do not refresh the page yet.</span>'
        );
        return;
      }
  
      requestAnimationFrame(() => {
        setStatus(
          '<span style="color:#16a34a;">' +
          ' -2 🪙 & -2 💗 penalty applied for using Lazy Forecast. ' +
          'No streak increase. Forecasts saved!' +
          '</span>'
        );
      });
    } catch (err) {
      setStatus(
        `<span style="color:red;"> Lazy Forecast failed: ${
          String(err?.message || err)
        }</span>`
      );
    } finally {
      lazySave.disabled = false;
    }
  });

  lazyBack?.addEventListener("click", (event) => {
    event.preventDefault();
    closeModal();
  });
}

async function applyLazyPenalty() {
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError) {
    throw new Error(`Unable to fetch user: ${authError.message}`);
  }

  const userId = user?.id;
  if (!userId) {
    throw new Error("Unable to apply lazy penalty (user not signed in).");
  }

  const { error } = await client.rpc("apply_lazy_penalty", {
    p_user_id: userId,
  });
  if (error) throw error;
}

function initDailyHelpModal() {
  const modal = document.getElementById("dailyHelpModal");
  const howToBtn = document.getElementById("howToBtn") || document.getElementById("helpBtn");
  const understoodBtn = document.getElementById("helpDoneBtn");

  if (!modal || !howToBtn || !understoodBtn) return;

  const showModal = () => modal.classList.remove("hidden");
  const hideModal = () => modal.classList.add("hidden");

  howToBtn.addEventListener("click", (e) => {  // show modal on How To button click
    e.preventDefault();
    showModal();
  });

  understoodBtn.addEventListener("click", (e) => {  // close modal only with Understood button
    e.preventDefault();
    hideModal();
  });

  const xButtons = modal.querySelectorAll(  // hide close UI inside modal
    '#helpCloseBtn, .help-close, .close-btn, .modal-close, [aria-label="Close"], [data-modal-close]'
  );
  xButtons.forEach((btn) => {
    btn.style.display = "none";
    btn.setAttribute("aria-hidden", "true");
    btn.tabIndex = -1;
    btn.disabled = true;
  });

  modal.classList.add("hidden");
}

async function updateHourlyScoreGlow() {
  if (!document.getElementById("hourlyForm")) return;

  const btn = document.getElementById("hourlyScoreBtn");
  if (!btn) return;

  btn.classList.remove("new-scores");
  if (!userId) return;

  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23"
      }).formatToParts(new Date()).map(
        ({ type, value }) => [type, value]
      )
    );

    const today = `${parts.year}-${parts.month}-${parts.day}`;
    const hour = Number(parts.hour);
    const startDate = hour >= 13 ? today : addDaysYmd(today, -1);

    const viewedKey = `glean_scores_viewed_${userId}_temps_hourly`;
    const viewedScores = new Set(
      JSON.parse(localStorage.getItem(viewedKey) || "[]")
    );

    const { data, error } = await client
      .from("hourly_scores")
      .select("*")
      .eq("user_id", userId)
      .gte("date", startDate)
      .lte("date", today);

    if (error) throw error;

    const hasNewScore = (data || []).some(s => {
      const inWindow =
        (s.date === startDate && Number(s.hour) >= 13 &&
          (startDate !== today || Number(s.hour) <= hour)) ||
        (startDate !== today && s.date === today &&
          Number(s.hour) <= hour);

      const hasForecast = [
        "forecast_temp", "forecast", "predicted_temp",
        "forecast_value", "temp_forecast", "guess", "prediction"
      ].some(key => s[key] != null && s[key] !== "");

      const scoreKey = `${s.date}:${s.hour}:${s.city_id}`;

      return inWindow && hasForecast && !viewedScores.has(scoreKey);
    });

    btn.classList.toggle("new-scores", hasNewScore);
  } catch (error) {
    console.warn("Unable to check new Hourly scores:", error);
  }
}

async function updateDailyScoreGlow() {
  if (!document.getElementById("tempsForm")) return;

  const btn = document.getElementById("dailyScoreBtn");
  if (!btn) return;

  btn.classList.remove("new-scores");
  if (!userId) return;

  try {
    const scoreDate = addDaysYmd(getPTTodayYmd(), -1);
    const viewedKey = `glean_scores_viewed_${userId}_temps_daily`;

    if (localStorage.getItem(viewedKey) === scoreDate) return;

    const { data, error } = await client
      .from("daily_scores")
      .select("forecast_high, forecast_low")
      .eq("user_id", userId)
      .eq("date", scoreDate)
      .or("forecast_high.not.is.null,forecast_low.not.is.null")
      .limit(1);

    if (error) throw error;

    btn.classList.toggle("new-scores", Boolean(data?.length));
  } catch (error) {
    console.warn("Unable to check new Temps scores:", error);
  }
}

// Keep daily forecast date UI synchronized with PT auto-selection rules and return whether date UI changed
function syncDailyDateUI(force = false) {
  const didDateUIChange = force || applyNoonAutoSelect();
  if (!isDailyPage) return didDateUIChange;

  refreshForecastDayOptions();
  updateCurrentDate();
  syncLazyButtonState();  // keep Lazy button in sync with the new date
  return didDateUIChange;
}

document.addEventListener('DOMContentLoaded', async () => {  // main init
  await handleAuthCallbackFromUrl();
  detectPageMode();
  initBindings();
  applyNoonAutoSelect();
  syncLazyButtonState();
  refreshForecastDayOptions();
  initDateRolloverWatcher();

  if (typeof initDailyHelpModal === 'function') {
    initDailyHelpModal();
  }

  const session = await ensureSessionForDailySave();
  if (!session?.user?.id) {
    setStatus("<span style='color:orange;'> No active session yet… </span>");
  } else {
    userId = session.user.id;
    setStatus("");  // once session exists before any form logic runs, the first forecast save succeeds, and the warning clears
  }

  void updateDailyScoreGlow();
  void updateHourlyScoreGlow();
  await loadCities();
  if (document.getElementById('hourSelector')) { buildHourSelector(); }

  let hourlyRolloverTimer = null;
  function getETOffsetMinutes(date = new Date()) {
    const tz = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      timeZoneName: 'shortOffset'
    }).formatToParts(date).find(p => p.type === 'timeZoneName')?.value;
  
    if (tz === 'EDT') return -240;
    if (tz === 'EST') return -300;
  
    const match = tz?.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/);
    if (!match) return 0;
    const h = Number(match[1]);
    const m = Number(match[2] || 0);
    return h * 60 + (h < 0 ? -m : m);
  }
  
  function msUntilNext8pmET() {
    const etParts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date()).map(p => [p.type, p.value])
    );
  
    const y = Number(etParts.year);
    const mo = Number(etParts.month) - 1;
    const d = Number(etParts.day);
  
    const offsetMin = getETOffsetMinutes();
    const rolloverHourET = getDailyCutoffHour(TIMEZONE_PT) === 12 ? 20 : 19;
    let target = Date.UTC(y, mo, d, rolloverHourET, 0, 0) - offsetMin * 60 * 1000;
    const now = Date.now();
  
    if (target <= now) target += 24 * 60 * 60 * 1000;  // next day
    return target - now;
  }
  
  function scheduleHourlyPageRollover() {
    clearTimeout(hourlyRolloverTimer);
  
    hourlyRolloverTimer = setTimeout(async () => {
      if (!isHourlyPage) return;
      hourlyCurrentDateKey = updateHourlyCurrentDate();
      await buildHourlyGrid();
      scheduleHourlyPageRollover();  // schedule for next day at 8PM ET
    }, msUntilNext8pmET());
  }
  
  if (isHourlyPage) {
    hourlyCurrentDateKey = updateHourlyCurrentDate();
    await buildHourlyGrid();
    scheduleHourlyPageRollover();
  }
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    void updateDailyScoreGlow();
    void updateHourlyScoreGlow();
  }
});
