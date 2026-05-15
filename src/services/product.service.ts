import type { Product } from '@prisma/client';
import { prisma } from '../database/prismaClient';
import { HttpError } from '../helpers/httpError';
import type { CreateProductPayload } from '../types/api.types';
import {
  cleanupProductInRedis,
  ensureRedisStock,
  getProductStockFromRedis,
  setProductStockInRedis,
} from './redis/redis.service';

export const createProduct = async ({
  name,
  totalStock,
}: CreateProductPayload): Promise<Product> => {
  const product = await prisma.product.create({
    data: { name, totalStock },
  });

  await setProductStockInRedis(product);

  return product;
};

export const findProductOrFail = async (productId: string): Promise<Product> => {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) {
    throw new HttpError(404, `Product ${productId} not found`);
  }

  return product;
};

export const getProductStatus = async (productId: string) => {
  const product = await findProductOrFail(productId);
  await ensureRedisStock(product);
  await cleanupProductInRedis(productId);

  const { totalStock, soldStock, reservedStock } =
    await getProductStockFromRedis(product);

  return {
    productId,
    totalStock,
    soldStock,
    reservedStock,
    availableStock: Math.max(totalStock - soldStock - reservedStock, 0),
  };
};
