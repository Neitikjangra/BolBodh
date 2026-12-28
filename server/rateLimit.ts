import { config } from './config.ts';
import { AppError } from './security.ts';

class InMemoryRateLimiter {
  private hits = new Map<string, number[]>();
  private readonly windowMs = 60_000;

  check(key: string): void {
    const limit = config.rateLimitPerMinute;
    if (limit <= 0) return;

    const now = Date.now();
    const bucket = (this.hits.get(key) ?? []).filter(
      (timestamp) => now - timestamp <= this.windowMs,
    );

    if (bucket.length >= limit) {
      const retryAfter = Math.max(
        1,
        Math.ceil((this.windowMs - (now - bucket[0])) / 1000),
      );
      throw new AppError(429, `Rate limit exceeded. Try again in ${retryAfter}s.`);
    }

    bucket.push(now);
    this.hits.set(key, bucket);
  }
}

export const rateLimiter = new InMemoryRateLimiter();
