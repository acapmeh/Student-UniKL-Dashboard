export interface TimeoutResult<T> {
  value: T;
  timedOut: boolean;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallbackValue: T
): Promise<TimeoutResult<T>> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let settled = false;

  const timeoutPromise = new Promise<TimeoutResult<T>>((resolve) => {
    timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ value: fallbackValue, timedOut: true });
      }
    }, Math.max(0, timeoutMs));
  });

  const wrappedPromise = promise.then(
    (value) => {
      if (timer !== null) clearTimeout(timer);
      settled = true;
      return { value, timedOut: false };
    },
    (err) => {
      if (timer !== null) clearTimeout(timer);
      settled = true;
      throw err;
    }
  );

  return Promise.race([wrappedPromise, timeoutPromise]);
}

export interface CachedSupabaseSession {
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
    [key: string]: unknown;
  };
  access_token?: string;
}

export function readCachedSupabaseSession(
  storageLike?: Pick<Storage, 'length' | 'key' | 'getItem'> | null
): CachedSupabaseSession | null {
  if (!storageLike) return null;

  try {
    for (let i = 0; i < storageLike.length; i += 1) {
      const key = storageLike.key(i);
      if (!key || !/^sb-[a-z0-9-]+-auth-token$/i.test(key)) continue;

      const raw = storageLike.getItem(key);
      if (!raw) continue;

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }

      if (!parsed || typeof parsed !== 'object') continue;
      const obj = parsed as Record<string, unknown>;
      const userObj =
        obj.user && typeof obj.user === 'object'
          ? (obj.user as Record<string, unknown>)
          : obj.currentSession &&
              typeof obj.currentSession === 'object' &&
              (obj.currentSession as Record<string, unknown>).user &&
              typeof (obj.currentSession as Record<string, unknown>).user === 'object'
            ? ((obj.currentSession as Record<string, unknown>).user as Record<string, unknown>)
            : null;

      if (userObj && typeof userObj.id === 'string' && userObj.id.length > 0) {
        return {
          user: userObj as CachedSupabaseSession['user'],
          access_token:
            typeof obj.access_token === 'string' ? obj.access_token : undefined,
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}
