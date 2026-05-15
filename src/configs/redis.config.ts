import { createClient } from 'redis';
import { env } from './env.config';

export const redis = createClient({
  socket: {
    host: env.redisHost,
    port: env.redisPort,
  },
});

redis.on('error', (error) => {
  console.error('Redis client error', error);
});

export const connectRedis = async (): Promise<void> => {
  if (!redis.isOpen) {
    await redis.connect();
  }
};

export const disconnectRedis = async (): Promise<void> => {
  if (redis.isOpen) {
    await redis.quit();
  }
};
