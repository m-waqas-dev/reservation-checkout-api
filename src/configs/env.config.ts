export const env = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '127.0.0.1',
  redisHost: process.env.REDIS_HOST ?? 'localhost',
  redisPort: Number(process.env.REDIS_PORT ?? 6379),
  reservationTtlSeconds: Number(process.env.RESERVATION_TTL_SECONDS ?? 600),
  reservationCleanupIntervalMs: Number(
    process.env.RESERVATION_CLEANUP_INTERVAL_MS ?? 30000,
  ),
  throttleWindowMs: Number(process.env.THROTTLE_TTL_MS ?? 60000),
  throttleLimit: Number(process.env.THROTTLE_LIMIT ?? 120),
};
