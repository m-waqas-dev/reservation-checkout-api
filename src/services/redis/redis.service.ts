import { randomUUID } from 'node:crypto';
import type { Product } from '@prisma/client';
import { connectRedis, redis } from '../../configs/redis.config';
import { HttpError } from '../../helpers/httpError';
import type {
  ReservationRequestItem,
  ReserveSuccess,
} from '../../types/api.types';

const redisTransactionMaxRetries = 8;

export const productStockKey = (productId: string) => `product:${productId}:stock`;
const productReservationsKey = (productId: string) =>
  `product:${productId}:reservations`;
const reservationKey = (reservationId: string) => `reservation:${reservationId}`;
const reservationTokensKey = (reservationId: string) =>
  `reservation:${reservationId}:tokens`;
const reservationItemKey = (token: string) => `reservation_item:${token}`;

export interface RedisProductStock {
  totalStock: number;
  soldStock: number;
  reservedStock: number;
}

type ProductStockInput = Pick<Product, 'id' | 'totalStock' | 'soldStock'>;
type RedisClient = typeof redis;

interface ReservationTokenData {
  token: string;
  itemKey: string;
  productId: string;
  quantity: number;
  status: string | null;
}

const isWatchError = (error: unknown): boolean =>
  error instanceof Error && error.constructor.name === 'WatchError';

const createTransactionClient = async (): Promise<RedisClient> => {
  await connectRedis();
  const client = redis.duplicate();
  client.on('error', (error) => {
    console.error('Redis transaction client error', error);
  });
  await client.connect();
  return client;
};

const runWithOptimisticLock = async <T>(
  operation: (client: RedisClient) => Promise<T>,
): Promise<T> => {
  for (let attempt = 1; attempt <= redisTransactionMaxRetries; attempt += 1) {
    const client = await createTransactionClient();

    try {
      return await operation(client);
    } catch (error) {
      if (isWatchError(error) && attempt < redisTransactionMaxRetries) {
        continue;
      }

      throw error;
    } finally {
      if (client.isOpen) {
        await client.quit();
      }
    }
  }

  throw new HttpError(409, 'Reservation conflict, please retry');
};

const getStockNumbers = async (
  client: RedisClient,
  productId: string,
): Promise<RedisProductStock> => {
  const [total, sold, reserved] = await client.hmGet(
    productStockKey(productId),
    ['total', 'sold', 'reserved'],
  );

  return {
    totalStock: Number(total ?? 0),
    soldStock: Number(sold ?? 0),
    reservedStock: Number(reserved ?? 0),
  };
};

const readReservationTokenData = async (
  client: RedisClient,
  token: string,
): Promise<ReservationTokenData> => {
  const itemKey = reservationItemKey(token);
  const [productId, quantity, status] = await client.hmGet(itemKey, [
    'productId',
    'quantity',
    'status',
  ]);

  return {
    token,
    itemKey,
    productId: productId ?? '',
    quantity: Number(quantity ?? 0),
    status,
  };
};

export const setProductStockInRedis = async (
  product: ProductStockInput,
): Promise<void> => {
  await connectRedis();
  await redis.hSet(productStockKey(product.id), {
    total: String(product.totalStock),
    sold: String(product.soldStock),
    reserved: '0',
  });
};

export const resetProductStockInRedis = async (
  product: ProductStockInput,
): Promise<void> => {
  await connectRedis();
  await redis.del([productStockKey(product.id), productReservationsKey(product.id)]);
  await setProductStockInRedis(product);
};

export const clearReservationDataInRedis = async (): Promise<void> => {
  await connectRedis();
  const reservationKeys = await redis.keys('reservation:*');
  const reservationItemKeys = await redis.keys('reservation_item:*');
  const keys = [...reservationKeys, ...reservationItemKeys];
  if (keys.length > 0) {
    await redis.del(keys);
  }
};

export const getProductStockFromRedis = async (
  product: Product,
): Promise<RedisProductStock> => {
  await connectRedis();
  const [total, sold, reserved] = await redis.hmGet(
    productStockKey(product.id),
    ['total', 'sold', 'reserved'],
  );

  return {
    totalStock: Number(total ?? product.totalStock),
    soldStock: Number(sold ?? product.soldStock),
    reservedStock: Number(reserved ?? 0),
  };
};

export const reserveInRedis = async (
  userId: string,
  items: ReservationRequestItem[],
  ttlSeconds: number,
): Promise<ReserveSuccess> => {
  const reservationId = randomUUID();
  const now = Date.now();
  const expiresAt = now + ttlSeconds * 1000;

  await Promise.all(items.map((item) => cleanupProductInRedis(item.productId)));

  await runWithOptimisticLock(async (client) => {
    const productIds = items.map((item) => item.productId);
    const watchedKeys = productIds.flatMap((productId) => [
      productStockKey(productId),
      productReservationsKey(productId),
    ]);

    await client.watch(watchedKeys);

    for (const item of items) {
      const stock = await getStockNumbers(client, item.productId);
      const available = stock.totalStock - stock.soldStock - stock.reservedStock;

      if (available < item.quantity) {
        await client.unwatch();
        throw new HttpError(409, 'Insufficient stock', {
          productId: item.productId,
          available,
        });
      }
    }

    const multi = client.multi();
    multi.hSet(reservationKey(reservationId), {
      userId,
      status: 'reserved',
      expiresAt: String(expiresAt),
      createdAt: String(now),
    });
    multi.expire(reservationKey(reservationId), ttlSeconds);

    for (const item of items) {
      const token = `${reservationId}:${item.productId}`;
      multi.hIncrBy(productStockKey(item.productId), 'reserved', item.quantity);
      multi.zAdd(productReservationsKey(item.productId), {
        score: expiresAt,
        value: token,
      });
      multi.sAdd(reservationTokensKey(reservationId), token);
      multi.hSet(reservationItemKey(token), {
        reservationId,
        productId: item.productId,
        quantity: String(item.quantity),
        status: 'reserved',
        expiresAt: String(expiresAt),
      });
      multi.expire(reservationItemKey(token), ttlSeconds + 86400);
    }

    multi.expire(reservationTokensKey(reservationId), ttlSeconds + 86400);
    await multi.exec();
  });

  return {
    reservationId,
    userId,
    expiresAt: new Date(expiresAt).toISOString(),
    items,
  };
};

export const cancelInRedis = async (
  reservationId: string,
  userId: string,
): Promise<void> => {
  await runWithOptimisticLock(async (client) => {
    const key = reservationKey(reservationId);
    const tokensKey = reservationTokensKey(reservationId);

    await client.watch([key, tokensKey]);

    const currentUserId = await client.hGet(key, 'userId');
    if (currentUserId !== userId) {
      await client.unwatch();
      throw new HttpError(404, 'Reservation not found for this user');
    }

    const tokens = await client.sMembers(tokensKey);
    const itemKeys = tokens.map(reservationItemKey);
    if (itemKeys.length > 0) {
      await client.watch(itemKeys);
    }

    const tokenData = await Promise.all(
      tokens.map((token) => readReservationTokenData(client, token)),
    );
    const stockKeys = [
      ...new Set(
        tokenData
          .filter((item) => item.productId)
          .map((item) => productStockKey(item.productId)),
      ),
    ];
    if (stockKeys.length > 0) {
      await client.watch(stockKeys);
    }

    const multi = client.multi();
    for (const item of tokenData) {
      if (item.status === 'reserved' && item.productId && item.quantity > 0) {
        multi.hIncrBy(productStockKey(item.productId), 'reserved', -item.quantity);
        multi.zRem(productReservationsKey(item.productId), item.token);
        multi.hSet(item.itemKey, 'status', 'cancelled');
      }
    }
    multi.hSet(key, {
      status: 'cancelled',
      cancelledAt: String(Date.now()),
    });
    await multi.exec();
  });
};

export const checkoutInRedis = async (
  reservationId: string,
  userId: string,
): Promise<void> => {
  await runWithOptimisticLock(async (client) => {
    const key = reservationKey(reservationId);
    const tokensKey = reservationTokensKey(reservationId);

    await client.watch([key, tokensKey]);

    const [currentUserId, status, expiresAt] = await client.hmGet(key, [
      'userId',
      'status',
      'expiresAt',
    ]);
    if (currentUserId !== userId || status !== 'reserved') {
      await client.unwatch();
      throw new HttpError(404, 'Reservation not found for this user');
    }
    if (Number(expiresAt ?? 0) <= Date.now()) {
      await client.unwatch();
      throw new HttpError(400, 'Reservation has expired');
    }

    const tokens = await client.sMembers(tokensKey);
    if (tokens.length === 0) {
      await client.unwatch();
      throw new HttpError(404, 'Reservation not found for this user');
    }

    const itemKeys = tokens.map(reservationItemKey);
    await client.watch(itemKeys);
    const tokenData = await Promise.all(
      tokens.map((token) => readReservationTokenData(client, token)),
    );

    if (tokenData.some((item) => item.status !== 'reserved')) {
      await client.unwatch();
      throw new HttpError(404, 'Reservation not found for this user');
    }

    const stockKeys = [
      ...new Set(tokenData.map((item) => productStockKey(item.productId))),
    ];
    await client.watch(stockKeys);

    const multi = client.multi();
    for (const item of tokenData) {
      multi.hIncrBy(productStockKey(item.productId), 'reserved', -item.quantity);
      multi.hIncrBy(productStockKey(item.productId), 'sold', item.quantity);
      multi.zRem(productReservationsKey(item.productId), item.token);
      multi.hSet(item.itemKey, 'status', 'checked_out');
    }
    multi.hSet(key, {
      status: 'checked_out',
      checkedOutAt: String(Date.now()),
    });
    await multi.exec();
  });
};

export const cleanupProductInRedis = async (productId: string): Promise<number> => {
  const now = Date.now();

  return runWithOptimisticLock(async (client) => {
    const stockKey = productStockKey(productId);
    const zkey = productReservationsKey(productId);
    await client.watch([stockKey, zkey]);

    const expiredTokens = await client.zRangeByScore(zkey, '-inf', now);
    if (expiredTokens.length === 0) {
      await client.unwatch();
      return 0;
    }

    const itemKeys = expiredTokens.map(reservationItemKey);
    await client.watch(itemKeys);

    const expiredItems = await Promise.all(
      expiredTokens.map((token) => readReservationTokenData(client, token)),
    );

    const multi = client.multi();
    for (const item of expiredItems) {
      if (item.status === 'reserved' && item.quantity > 0) {
        multi.hIncrBy(stockKey, 'reserved', -item.quantity);
        multi.hSet(item.itemKey, 'status', 'expired');
      }
      multi.zRem(zkey, item.token);
    }

    await multi.exec();
    return expiredTokens.length;
  });
};

export const ensureRedisStock = async (product: Product): Promise<void> => {
  await connectRedis();
  const key = productStockKey(product.id);
  await Promise.all([
    redis.hSetNX(key, 'total', String(product.totalStock)),
    redis.hSetNX(key, 'sold', String(product.soldStock)),
    redis.hSetNX(key, 'reserved', '0'),
  ]);
};
