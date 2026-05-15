import 'dotenv/config';
import { prisma } from '../../database/prismaClient';
import { disconnectRedis } from '../../configs/redis.config';
import {
  clearReservationDataInRedis,
  resetProductStockInRedis,
} from '../../services/redis/redis.service';

const products = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    name: 'Flash Deal Headphones',
    totalStock: 5,
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    name: 'Mechanical Keyboard',
    totalStock: 3,
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    name: 'USB-C Dock',
    totalStock: 2,
  },
];

const main = async () => {
  const existingReservationIds = await prisma.reservationItem.findMany({
    where: { productId: { in: products.map((product) => product.id) } },
    select: { reservationId: true },
    distinct: ['reservationId'],
  });

  await prisma.orderItem.deleteMany({
    where: { productId: { in: products.map((product) => product.id) } },
  });
  await prisma.order.deleteMany({
    where: {
      reservationId: {
        in: existingReservationIds.map((item) => item.reservationId),
      },
    },
  });
  await prisma.reservationItem.deleteMany({
    where: { productId: { in: products.map((product) => product.id) } },
  });

  for (const product of products) {
    await prisma.product.upsert({
      where: { id: product.id },
      update: {
        name: product.name,
        totalStock: product.totalStock,
        soldStock: 0,
      },
      create: {
        id: product.id,
        name: product.name,
        totalStock: product.totalStock,
        soldStock: 0,
      },
    });

    await resetProductStockInRedis({ ...product, soldStock: 0 });
  }

  await clearReservationDataInRedis();

  console.log('Seeded products:');
  for (const product of products) {
    console.log(`- ${product.name}: ${product.id} stock=${product.totalStock}`);
  }
  console.log('Test user A: 11111111-1111-4111-8111-111111111111');
  console.log('Test user B: 22222222-2222-4222-8222-222222222222');
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectRedis();
    await prisma.$disconnect();
  });
