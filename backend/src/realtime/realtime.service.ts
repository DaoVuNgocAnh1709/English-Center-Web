import { randomUUID } from "node:crypto";
import { Injectable, MessageEvent, OnModuleInit, Optional } from "@nestjs/common";
import { Role } from "@prisma/client";
import { Observable, Subject, filter, interval, map, merge } from "rxjs";
import { RedisService } from "../redis/redis.service";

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

type RedisEnvelope<T> = {
  origin: string;
  data: T;
};

const CHANNEL_PUBLIC = "rt:public";
const CHANNEL_USER = "rt:user";
const CHANNEL_INVALIDATE = "rt:invalidate";
const REDIS_SESSION_PREFIX = "sess:";
const REDIS_PUBLIC_PREFIX = "pub:";

@Injectable()
export class RealtimeService implements OnModuleInit {
  private readonly instanceId = randomUUID();
  private readonly publicSubject = new Subject<PublicRealtimeEvent>();
  private readonly userSubject = new Subject<UserRealtimeEvent>();

  // Bounded L1 in-memory caches backed by L2 Redis (48MB cap on t2.micro)
  private readonly sessionCache = new Map<string, CachedSessionInfo>();
  private readonly publicCache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlightLoads = new Map<string, Promise<unknown>>();

  constructor(@Optional() private readonly redis?: RedisService) {}

  async onModuleInit() {
    if (!this.redis?.isEnabled()) return;
    await this.redis.subscribe(
      [CHANNEL_PUBLIC, CHANNEL_USER, CHANNEL_INVALIDATE],
      (channel, raw) => {
        try {
          const envelope = JSON.parse(raw) as RedisEnvelope<unknown>;
          if (!envelope || envelope.origin === this.instanceId) return;
          if (channel === CHANNEL_PUBLIC) {
            this.publicSubject.next(envelope.data as PublicRealtimeEvent);
          } else if (channel === CHANNEL_USER) {
            const evt = envelope.data as UserRealtimeEvent;
            if (evt.type === "SESSION_REVOKED") {
              this.invalidateUserSessionsLocal(evt.userId);
            }
            this.userSubject.next(evt);
          } else if (channel === CHANNEL_INVALIDATE) {
            const info = envelope.data as {
              scope: "public" | "session" | "user_sessions";
              key?: string;
            };
            if (info.scope === "public") {
              this.invalidatePublicCacheLocal(info.key);
            } else if (info.scope === "session" && info.key) {
              this.sessionCache.delete(info.key);
            } else if (info.scope === "user_sessions" && info.key) {
              this.invalidateUserSessionsLocal(info.key);
            }
          }
        } catch {
          // ignore malformed pubsub message
        }
      },
    );
  }

  // --- SSE Emitters ---

  emitPublic(
    type: PublicRealtimeEvent["type"],
    payload: Record<string, unknown> = {},
  ) {
    const event: PublicRealtimeEvent = { type, payload, ts: Date.now() };
    this.publicSubject.next(event);
    void this.redis?.publish(CHANNEL_PUBLIC, {
      origin: this.instanceId,
      data: event,
    });
  }

  emitToUser(
    userId: string,
    type: UserRealtimeEvent["type"],
    payload: Record<string, unknown> = {},
    excludeSessionId?: string,
  ) {
    const event: UserRealtimeEvent = {
      userId,
      excludeSessionId,
      type,
      payload,
      ts: Date.now(),
    };
    this.userSubject.next(event);
    void this.redis?.publish(CHANNEL_USER, {
      origin: this.instanceId,
      data: event,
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

  // --- Session Validation Cache (L1 Memory + L2 Redis) ---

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

  async getCachedSessionAsync(sessionId: string): Promise<CachedSessionInfo | null> {
    const l1 = this.getCachedSession(sessionId);
    if (l1) return l1;
    if (!this.redis?.isReady()) return null;

    const l2 = await this.redis.getJson<CachedSessionInfo>(
      `${REDIS_SESSION_PREFIX}${sessionId}`,
    );
    if (!l2) return null;
    const now = Date.now();
    if (now > l2.cachedUntilMs || now > l2.expiresAtMs) {
      void this.redis.del(`${REDIS_SESSION_PREFIX}${sessionId}`);
      return null;
    }
    if (this.sessionCache.size > 5_000) {
      this.sessionCache.clear();
    }
    this.sessionCache.set(sessionId, l2);
    return l2;
  }

  setCachedSession(info: Omit<CachedSessionInfo, "cachedUntilMs">, ttlMs = 30_000) {
    // Keep L1 cache tightly bounded for t2.micro (1 GiB RAM)
    if (this.sessionCache.size > 5_000) {
      this.sessionCache.clear();
    }
    const entry: CachedSessionInfo = {
      ...info,
      cachedUntilMs: Date.now() + ttlMs,
    };
    this.sessionCache.set(info.sessionId, entry);
    void this.redis?.setJson(
      `${REDIS_SESSION_PREFIX}${info.sessionId}`,
      entry,
      Math.max(5, Math.ceil(ttlMs / 1000)),
    );
  }

  invalidateSession(sessionId: string) {
    this.sessionCache.delete(sessionId);
    void this.redis?.del(`${REDIS_SESSION_PREFIX}${sessionId}`);
    void this.redis?.publish(CHANNEL_INVALIDATE, {
      origin: this.instanceId,
      data: { scope: "session", key: sessionId },
    });
  }

  private invalidateUserSessionsLocal(userId: string) {
    const removedIds: string[] = [];
    for (const [key, value] of this.sessionCache.entries()) {
      if (value.userId === userId) {
        this.sessionCache.delete(key);
        removedIds.push(key);
      }
    }
    return removedIds;
  }

  invalidateUserSessions(userId: string) {
    const removedIds = this.invalidateUserSessionsLocal(userId);
    if (removedIds.length > 0) {
      void this.redis?.del(
        ...removedIds.map((id) => `${REDIS_SESSION_PREFIX}${id}`),
      );
    }
    void this.redis?.publish(CHANNEL_INVALIDATE, {
      origin: this.instanceId,
      data: { scope: "user_sessions", key: userId },
    });
  }

  // --- Public Read Cache (L1 Memory + L2 Redis + Single-Flight) ---

  getPublicCache<T>(key: string): T | null {
    const entry = this.publicCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAtMs) {
      this.publicCache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  setPublicCache<T>(key: string, value: T, ttlMs = 20_000) {
    if (this.publicCache.size > 300) {
      this.publicCache.clear();
    }
    this.publicCache.set(key, {
      value,
      expiresAtMs: Date.now() + ttlMs,
    });
    void this.redis?.setJson(
      `${REDIS_PUBLIC_PREFIX}${key}`,
      value,
      Math.max(5, Math.ceil(ttlMs / 1000)),
    );
  }

  async getOrSetPublicCache<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<T> {
    const l1 = this.getPublicCache<T>(key);
    if (l1 !== null) return l1;

    const existing = this.inFlightLoads.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const task = (async () => {
      if (this.redis?.isReady()) {
        const l2 = await this.redis.getJson<T>(`${REDIS_PUBLIC_PREFIX}${key}`);
        if (l2 !== null) {
          if (this.publicCache.size > 300) this.publicCache.clear();
          this.publicCache.set(key, {
            value: l2,
            expiresAtMs: Date.now() + Math.min(ttlMs, 15_000),
          });
          return l2;
        }
      }
      const fresh = await loader();
      this.setPublicCache(key, fresh, ttlMs);
      return fresh;
    })();

    this.inFlightLoads.set(key, task);
    try {
      return await task;
    } finally {
      this.inFlightLoads.delete(key);
    }
  }

  private invalidatePublicCacheLocal(prefix?: string) {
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

  invalidatePublicCache(prefix?: string) {
    this.invalidatePublicCacheLocal(prefix);
    void this.redis?.delByPrefix(`${REDIS_PUBLIC_PREFIX}${prefix || ""}`);
    void this.redis?.publish(CHANNEL_INVALIDATE, {
      origin: this.instanceId,
      data: { scope: "public", key: prefix },
    });
  }
}
