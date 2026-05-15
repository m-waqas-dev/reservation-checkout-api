import { env } from '../configs/env.config';
import {
  ReservationItemStatus,
  type Order,
  type ReservationItem,
} from '@prisma/client';
import { prisma } from '../database/prismaClient';
import { HttpError } from '../helpers/httpError';
import type {
  CheckoutPayload,
  ReservationRequestItem,
  ReserveCartPayload,
  ReserveSuccess,
} from '../types/api.types';
import { findProductOrFail } from './product.service';
import {
  cancelInRedis,
  checkoutInRedis,
  cleanupProductInRedis,
  ensureRedisStock,
  reserveInRedis,
} from './redis/redis.service';

const mergeDuplicateItems = (
  items: ReservationRequestItem[],
): ReservationRequestItem[] => {
  const merged = new Map<string, number>();
  for (const item of items) {
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
  }

  return [...merged.entries()].map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
};

export const reserveCart = async ({
  userId,
  items,
}: ReserveCartPayload): Promise<ReserveSuccess> => {
  const mergedItems = mergeDuplicateItems(items);

  for (const item of mergedItems) {
    const product = await findProductOrFail(item.productId);
    await ensureRedisStock(product);
  }

  const result = await reserveInRedis(
    userId,
    mergedItems,
    env.reservationTtlSeconds,
  );

  try {
    await prisma.reservationItem.createMany({
      data: result.items.map((item) => ({
        reservationId: result.reservationId,
        userId,
        productId: item.productId,
        quantity: item.quantity,
        expiresAt: new Date(result.expiresAt),
      })),
    });
  } catch (error) {
    await cancelInRedis(result.reservationId, userId);
    throw error;
  }

  return result;
};

export const cancelReservation = async (reservationId: string, userId: string) => {
  await cancelInRedis(reservationId, userId);

  await prisma.reservationItem.updateMany({
    where: { reservationId, userId, status: ReservationItemStatus.RESERVED },
    data: { status: ReservationItemStatus.CANCELLED },
  });

  return { reservationId, status: 'cancelled' };
};

export const getReservedItemsOrFail = async (
  reservationId: string,
  userId: string,
): Promise<ReservationItem[]> => {
  const items = await prisma.reservationItem.findMany({
    where: { reservationId, userId, status: ReservationItemStatus.RESERVED },
  });

  if (items.length === 0) {
    throw new HttpError(404, 'Reservation not found for this user');
  }

  if (items.some((item) => item.expiresAt.getTime() <= Date.now())) {
    throw new HttpError(400, 'Reservation has expired');
  }

  return items;
};

export const markReservationCheckedOut = async (
  reservationId: string,
  userId: string,
): Promise<void> => {
  await prisma.reservationItem.updateMany({
    where: { reservationId, userId, status: ReservationItemStatus.RESERVED },
    data: { status: ReservationItemStatus.CHECKED_OUT },
  });
};

export const checkoutReservation = async ({
  userId,
  reservationId,
}: CheckoutPayload): Promise<Order> => {
  const reservedItems = await getReservedItemsOrFail(reservationId, userId);
  await checkoutInRedis(reservationId, userId);

  const order = await prisma.$transaction(async (tx) => {
    const savedOrder = await tx.order.create({
      data: {
        userId,
        reservationId,
        items: {
          create: reservedItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        },
      },
      include: { items: true },
    });

    for (const item of reservedItems) {
      await tx.product.update({
        where: { id: item.productId },
        data: { soldStock: { increment: item.quantity } },
      });
    }

    return savedOrder;
  });

  await markReservationCheckedOut(reservationId, userId);

  return order;
};

export const cleanupExpiredReservations = async (): Promise<void> => {
  const products = await prisma.product.findMany({ select: { id: true } });
  await Promise.all(products.map((product) => cleanupProductInRedis(product.id)));

  await prisma.reservationItem.updateMany({
    where: {
      status: ReservationItemStatus.RESERVED,
      expiresAt: { lt: new Date() },
    },
    data: { status: ReservationItemStatus.EXPIRED },
  });
};

export const startReservationCleanup = (): NodeJS.Timeout =>
  setInterval(() => {
    cleanupExpiredReservations().catch((error) => {
      console.error('Reservation cleanup failed', error);
    });
  }, env.reservationCleanupIntervalMs);
