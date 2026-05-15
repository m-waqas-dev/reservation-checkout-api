# Flash Sale Reservation API

Backend API for limited-stock flash sale reservations. Users can reserve products for 10 minutes, checkout before expiry, or cancel early. Redis optimistic transactions are used as the concurrency boundary so rapid parallel reserve requests cannot oversell stock.

## Tech Stack

- Node.js + Express + TypeScript
- PostgreSQL with Prisma ORM for durable products, reservation audit rows, and orders
- Supabase-compatible Postgres connection via `DATABASE_URL`
- Redis via the official `redis` Node package for hot stock counters, temporary reservation locks, TTL metadata, and optimistic `WATCH`/`MULTI` transactions
- Swagger/OpenAPI at `/docs`
- Custom request validators
- Express rate limit for basic abuse protection

## Start Project

```bash
cp .env.example .env
docker compose up -d
npm install
npm run db:migrate -- --name init
npm run start:dev
```

Build production JavaScript:

```bash
npm run build
npm start
```

API base URL:

```text
http://localhost:3000/api/v1
```

Swagger docs:

```text
http://localhost:3000/docs
```

## Endpoints

- `POST /api/v1/products` creates a product with initial stock.
- `GET /api/v1/products/:id/status` returns total, sold, reserved, and available stock.
- `POST /api/v1/reservations` reserves one or more SKU items for a user.
- `DELETE /api/v1/reservations/:reservationId` cancels a reservation.
- `POST /api/v1/checkout` finalizes a reservation into an order.

## Supabase Setup

Use your Supabase Postgres connection string as `DATABASE_URL`.

For app servers, Supabase generally recommends the pooled connection string. It looks like:

```text
postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?pgbouncer=true&connection_limit=1
```

Then run:

```bash
npm run db:deploy
```

For local development against Docker Postgres, keep the default `DATABASE_URL` from `.env.example` and run:

```bash
npm run db:migrate -- --name init
```

## Reservation Logic

Product stock is represented in Redis as:

```text
product:{productId}:stock => total, sold, reserved
```

Reservation items are indexed per product:

```text
product:{productId}:reservations => sorted set scored by expiresAt timestamp
reservation:{reservationId} => userId, status, expiresAt
reservation:{reservationId}:tokens => reservation item tokens
reservation_item:{reservationId}:{productId} => quantity and status
```

When a user reserves products, the Redis service uses a dedicated node-redis client connection with `WATCH` and `MULTI/EXEC`:

1. Releases expired reservations for all requested products.
2. Watches the affected stock keys.
3. Checks `available = total - sold - reserved` for every item.
4. If any item is short, returns an error and writes nothing.
5. If all items fit, runs one Redis transaction to increment each product's `reserved` count and create the reservation.

If another request changes watched stock before `EXEC`, Redis aborts the transaction and the service retries. That makes multi-SKU reservation safe: either every item is reserved or none are.

## Expiration

Reservations expire after `RESERVATION_TTL_SECONDS`, default `600` seconds. The reservation key itself receives a Redis TTL. Stock release is handled by cleanup logic using Redis sorted sets:

- Product status calls cleanup before reporting availability.
- A background cleanup service runs every `RESERVATION_CLEANUP_INTERVAL_MS`, default `30000`.
- Cleanup decrements Redis `reserved` counters for expired reservation items and marks database audit rows as `expired`.

This avoids relying on race-prone application-side reads during high concurrency.

## Checkout

Checkout uses a Redis optimistic transaction to:

1. Verify the reservation belongs to the user.
2. Verify it is still reserved and not expired.
3. Decrement Redis `reserved`.
4. Increment Redis `sold`.
5. Mark reservation items as checked out.

After Redis accepts the checkout transaction, Prisma writes the order to PostgreSQL and increments durable `soldStock` in a database transaction.

## Example Requests

Create product:

```bash
curl -X POST http://localhost:3000/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Flash Deal Headphones","totalStock":200}'
```

Reserve:

```bash
curl -X POST http://localhost:3000/api/v1/reservations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "11111111-1111-4111-8111-111111111111",
    "items": [
      { "productId": "PRODUCT_UUID", "quantity": 2 }
    ]
  }'
```

Checkout:

```bash
curl -X POST http://localhost:3000/api/v1/checkout \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "11111111-1111-4111-8111-111111111111",
    "reservationId": "RESERVATION_UUID"
  }'
```

## Postman

Import `postman/flash-sale-reservation-api.postman_collection.json`.

Set collection variables:

- `baseUrl`: `http://localhost:3000`
- `productId`: created product UUID
- `reservationId`: created reservation UUID
- `userId`: any UUID

## Test Data

Run Prisma seed:

```bash
npm run db:seed
```

Then follow [TEST_DATA.md](./TEST_DATA.md) for copy-paste curl requests covering create product, reserve, checkout, cancel, multi-item reservation, stock status, insufficient stock, and expiry.

## Notes

- Use Prisma migrations instead of schema sync. Commit generated migration files for production.
- Redis is required. The app does not fall back to database-only reservations because the concurrency guarantee depends on Redis `WATCH`/`MULTI` transactions.
