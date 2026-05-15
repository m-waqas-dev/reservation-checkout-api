import 'dotenv/config';
import { createServer } from 'node:http';
import { createApi } from './Api';
import { env } from './configs/env.config';
import { prisma } from './database/prismaClient';
import { connectRedis, disconnectRedis } from './configs/redis.config';
import { startReservationCleanup } from './services/reservation.service';

const app = createApi();
const server = createServer(app);

let cleanupTimer: NodeJS.Timeout | undefined;

const startServer = async () => {
  await connectRedis();
  cleanupTimer = startReservationCleanup();

  server.listen(env.port, env.host, () => {
    console.log(`Flash sale API running on http://${env.host}:${env.port}`);
  });
};

const shutdown = async () => {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
  }
  server.close(async () => {
    await disconnectRedis();
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer().catch(async (error) => {
  console.error('Failed to start server', error);
  await disconnectRedis();
  await prisma.$disconnect();
  process.exit(1);
});
