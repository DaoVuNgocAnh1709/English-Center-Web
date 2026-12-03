import { Injectable, MessageEvent } from "@nestjs/common";
import { Role } from "@prisma/client";
import { Observable, Subject, filter, interval, map, merge } from "rxjs";

export type PublicRealtimeEvent = {
  type: "EXAM_PUBLISHED" | "EXAM_UPDATED" | "MATERIAL_PUBLISHED";
  payload: Record<string, unknown>;
  ts: number;
};

export type UserRealtimeEvent = {
  userId: string;
  excludeSessionId?: string;
  type: "SESSION_REVOKED" | "ATTEMPT_GRADED" | "NOTIFICATION_NEW";
  payload: Record<string, unknown>;
  ts: number;
};

export type CachedSessionInfo = {
  sessionId: string;
  userId: string;
  email: string;
  role: Role;
  expiresAtMs: number;
  cachedUntilMs: number;
};

type CacheEntry<T> = {
  value: T;
  expiresAtMs: number;
};

@Injectable()
export class RealtimeService {
  private readonly publicSubject = new Subject<PublicRealtimeEvent>();
  private readonly userSubject = new Subject<UserRealtimeEvent>();

  // Short-lived in-memory caches for high concurrency (invalidated immediately on writes)
  private readonly sessionCache = new Map<string, CachedSessionInfo>();
  private readonly publicCache = new Map<string, CacheEntry<unknown>>();

  // --- SSE Emitters ---

  emitPublic(
    type: PublicRealtimeEvent["type"],
    payload: Record<string, unknown> = {},
  ) {
    this.publicSubject.next({ type, payload, ts: Date.now() });
  }

  emitToUser(
    userId: string,
    type: UserRealtimeEvent["type"],
    payload: Record<string, unknown> = {},
    excludeSessionId?: string,
  ) {
    this.userSubject.next({
      userId,
      excludeSessionId,
      type,
      payload,
      ts: Date.now(),
    });
  }

  emitSessionRevoked(userId: string, activeSessionId: string) {
    this.invalidateUserSessions(userId);
    this.emitToUser(
      userId,
      "SESSION_REVOKED",
      {
        reason: "LOGGED_IN_ELSEWHERE",
        message: "Tài khoản của bạn đã được đăng nhập ở một thiết bị khác.",
      },
      activeSessionId,
    );
  }

  // --- SSE Streams ---

  publicStream(): Observable<MessageEvent> {
    const events$ = this.publicSubject.asObservable().pipe(
      map((event): MessageEvent => ({ data: event })),
    );
    const heartbeat$ = interval(25_000).pipe(
      map((): MessageEvent => ({ data: { type: "HEARTBEAT", ts: Date.now() } })),
    );
    return merge(events$, heartbeat$);
  }

  userStream(userId: string, sessionId?: string): Observable<MessageEvent> {
    const events$ = this.userSubject.asObservable().pipe(
      filter(
        (event) =>
          event.userId === userId &&
          (!event.excludeSessionId || event.excludeSessionId !== sessionId),
      ),
      map(
        (event): MessageEvent => ({
          data: {
            type: event.type,
            payload: event.payload,
            ts: event.ts,
          },
        }),
      ),
    );
    const heartbeat$ = interval(25_000).pipe(
      map((): MessageEvent => ({ data: { type: "HEARTBEAT", ts: Date.now() } })),
    );
    return merge(events$, heartbeat$);
  }

  // --- Session Validation Cache (High Concurrency) ---

  getCachedSession(sessionId: string): CachedSessionInfo | null {
    const hit = this.sessionCache.get(sessionId);
    if (!hit) return null;
    const now = Date.now();
    if (now > hit.cachedUntilMs || now > hit.expiresAtMs) {
      this.sessionCache.delete(sessionId);
      return null;
    }
    return hit;
  }

  setCachedSession(info: Omit<CachedSessionInfo, "cachedUntilMs">, ttlMs = 20_000) {
    // Keep cache bounded
    if (this.sessionCache.size > 10_000) {
      this.sessionCache.clear();
    }
    this.sessionCache.set(info.sessionId, {
      ...info,
      cachedUntilMs: Date.now() + ttlMs,
    });
  }

  invalidateSession(sessionId: string) {
    this.sessionCache.delete(sessionId);
  }

  invalidateUserSessions(userId: string) {
    for (const [key, value] of this.sessionCache.entries()) {
      if (value.userId === userId) {
        this.sessionCache.delete(key);
      }
    }
  }

  // --- Public Read Cache (High Concurrency) ---

  getPublicCache<T>(key: string): T | null {
    const entry = this.publicCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAtMs) {
      this.publicCache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  setPublicCache<T>(key: string, value: T, ttlMs = 15_000) {
    if (this.publicCache.size > 500) {
      this.publicCache.clear();
    }
    this.publicCache.set(key, {
      value,
      expiresAtMs: Date.now() + ttlMs,
    });
  }

  invalidatePublicCache(prefix?: string) {
    if (!prefix) {
      this.publicCache.clear();
      return;
    }
    for (const key of this.publicCache.keys()) {
      if (key.startsWith(prefix)) {
        this.publicCache.delete(key);
      }
    }
  }
}
