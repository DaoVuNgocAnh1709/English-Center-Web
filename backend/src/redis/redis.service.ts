import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import Redis, { RedisOptions } from "ioredis";

const KEY_PREFIX = "hec:";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private subscriber: Redis | null = null;
  private readonly url = (process.env.REDIS_URL || "").trim();
  private ready = false;

  isEnabled(): boolean {
    return this.url.length > 0;
  }

  isReady(): boolean {
    return this.ready && this.client?.status === "ready";
  }

  private buildOptions(): RedisOptions {
    return {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 1500,
      enableOfflineQueue: false,
      retryStrategy(times) {
        return Math.min(times * 500, 10_000);
      },
    };
  }

  async onModuleInit() {
    if (!this.isEnabled()) {
      this.logger.log("REDIS_URL not set — running with local in-memory cache.");
      return;
    }

    const client = new Redis(this.url, this.buildOptions());
    client.on("ready", () => {
      this.ready = true;
      this.logger.log("Connected to Redis cache.");
    });
    client.on("close", () => {
      this.ready = false;
    });
    client.on("error", (err) => {
      this.ready = false;
      this.logger.warn(`Redis error (fail-open to local memory): ${err.message}`);
    });
    this.client = client;

    try {
      await client.connect();
    } catch (err) {
      this.ready = false;
      this.logger.warn(
        `Initial Redis connect failed (will retry in background): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async onModuleDestroy() {
    const closeQuietly = async (conn: Redis | null) => {
      if (!conn) return;
      try {
        await conn.quit();
      } catch {
        conn.disconnect();
      }
    };
    await Promise.all([closeQuietly(this.subscriber), closeQuietly(this.client)]);
    this.subscriber = null;
    this.client = null;
    this.ready = false;
  }

  async ping(): Promise<boolean> {
    if (!this.client || !this.isReady()) return false;
    try {
      const pong = await this.client.ping();
      return pong === "PONG";
    } catch {
      return false;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.client || !this.isReady()) return null;
    try {
      const raw = await this.client.get(`${KEY_PREFIX}${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.client || !this.isReady() || ttlSeconds <= 0) return;
    try {
      const serialized = JSON.stringify(value);
      await this.client.set(
        `${KEY_PREFIX}${key}`,
        serialized,
        "EX",
        Math.max(1, Math.ceil(ttlSeconds)),
      );
    } catch {
      // fail-open
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (!this.client || !this.isReady() || keys.length === 0) return;
    try {
      await this.client.del(...keys.map((k) => `${KEY_PREFIX}${k}`));
    } catch {
      // fail-open
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!this.client || !this.isReady()) return;
    const match = `${KEY_PREFIX}${prefix}*`;
    try {
      let cursor = "0";
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          "MATCH",
          match,
          "COUNT",
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== "0");
    } catch {
      // fail-open
    }
  }

  async incrementWithTtl(key: string, ttlSeconds: number): Promise<number | null> {
    if (!this.client || !this.isReady()) return null;
    const fullKey = `${KEY_PREFIX}${key}`;
    try {
      const count = await this.client.incr(fullKey);
      if (count === 1) {
        await this.client.expire(fullKey, Math.max(1, Math.ceil(ttlSeconds)));
      }
      return count;
    } catch {
      return null;
    }
  }

  async getNumber(key: string): Promise<number | null> {
    if (!this.client || !this.isReady()) return null;
    try {
      const raw = await this.client.get(`${KEY_PREFIX}${key}`);
      if (raw === null) return null;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async getTtlSeconds(key: string): Promise<number> {
    if (!this.client || !this.isReady()) return -1;
    try {
      return await this.client.ttl(`${KEY_PREFIX}${key}`);
    } catch {
      return -1;
    }
  }

  async setExString(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (!this.client || !this.isReady()) return false;
    try {
      await this.client.set(
        `${KEY_PREFIX}${key}`,
        value,
        "EX",
        Math.max(1, Math.ceil(ttlSeconds)),
      );
      return true;
    } catch {
      return false;
    }
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    if (!this.client || !this.isReady()) return;
    try {
      await this.client.publish(`${KEY_PREFIX}${channel}`, JSON.stringify(payload));
    } catch {
      // fail-open
    }
  }

  async subscribe(
    channels: string[],
    onMessage: (channel: string, message: string) => void,
  ): Promise<void> {
    if (!this.isEnabled() || channels.length === 0) return;
    if (!this.subscriber) {
      const sub = new Redis(this.url, {
        ...this.buildOptions(),
        commandTimeout: undefined,
      });
      sub.on("error", (err) => {
        this.logger.warn(`Redis subscriber error: ${err.message}`);
      });
      sub.on("message", (fullChannel, message) => {
        const stripped = fullChannel.startsWith(KEY_PREFIX)
          ? fullChannel.slice(KEY_PREFIX.length)
          : fullChannel;
        onMessage(stripped, message);
      });
      this.subscriber = sub;
      try {
        await sub.connect();
      } catch (err) {
        this.logger.warn(
          `Redis subscriber connect failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        return;
      }
    }
    try {
      await this.subscriber.subscribe(...channels.map((c) => `${KEY_PREFIX}${c}`));
    } catch (err) {
      this.logger.warn(
        `Redis subscribe failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
