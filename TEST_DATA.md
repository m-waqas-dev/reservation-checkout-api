# API Test Data

Start dependencies and migrate first:

```bash
docker compose up -d
npm run prisma:deploy
npm run db:seed
npm run start:dev
```

Base URL:

```text
http://127.0.0.1:3000/api/v1
```

Seeded products:

```text
Headphones: 00000000-0000-4000-8000-000000000101 stock=5
Keyboard:   00000000-0000-4000-8000-000000000102 stock=3
USB-C Dock: 00000000-0000-4000-8000-000000000103 stock=2
```

Users:

```text
User A: 11111111-1111-4111-8111-111111111111
User B: 22222222-2222-4222-8222-222222222222
```

## 1. Product Status

```bash
curl http://127.0.0.1:3000/api/v1/products/00000000-0000-4000-8000-000000000101/status
```

Expected at start:

```json
{
  "productId": "00000000-0000-4000-8000-000000000101",
  "totalStock": 5,
  "soldStock": 0,
  "reservedStock": 0,
  "availableStock": 5
}
```

## 2. Create Product

```bash
curl -X POST http://127.0.0.1:3000/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Gaming Mouse",
    "totalStock": 10
  }'
```

Copy the returned `id` if you want to test status/reservation with this new product.

## 3. Reserve Single Product

```bash
curl -X POST http://127.0.0.1:3000/api/v1/reservations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "11111111-1111-4111-8111-111111111111",
    "items": [
      {
        "productId": "00000000-0000-4000-8000-000000000101",
        "quantity": 2
      }
    ]
  }'
```

Copy the returned `reservationId`.

Check status again:

```bash
curl http://127.0.0.1:3000/api/v1/products/00000000-0000-4000-8000-000000000101/status
```

Expected:

```json
{
  "totalStock": 5,
  "soldStock": 0,
  "reservedStock": 2,
  "availableStock": 3
}
```

## 4. Checkout Reservation

Replace `RESERVATION_ID` with the value returned above:

```bash
curl -X POST http://127.0.0.1:3000/api/v1/checkout \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "11111111-1111-4111-8111-111111111111",
    "reservationId": "RESERVATION_ID"
  }'
```

Product status should now show sold stock:

```bash
curl http://127.0.0.1:3000/api/v1/products/00000000-0000-4000-8000-000000000101/status
```

Expected:

```json
{
  "totalStock": 5,
  "soldStock": 2,
  "reservedStock": 0,
  "availableStock": 3
}
```

## 5. Reserve Multiple Products

```bash
curl -X POST http://127.0.0.1:3000/api/v1/reservations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "22222222-2222-4222-8222-222222222222",
    "items": [
      {
        "productId": "00000000-0000-4000-8000-000000000102",
        "quantity": 1
      },
      {
        "productId": "00000000-0000-4000-8000-000000000103",
        "quantity": 1
      }
    ]
  }'
```

This reserves both items atomically.

## 6. Cancel Reservation

Replace `RESERVATION_ID` with the multi-product reservation ID:

```bash
curl -X DELETE http://127.0.0.1:3000/api/v1/reservations/RESERVATION_ID \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "22222222-2222-4222-8222-222222222222"
  }'
```

Check both statuses:

```bash
curl http://127.0.0.1:3000/api/v1/products/00000000-0000-4000-8000-000000000102/status
curl http://127.0.0.1:3000/api/v1/products/00000000-0000-4000-8000-000000000103/status
```

Reserved stock should return to `0`.

## 7. Insufficient Stock Test

USB-C Dock has stock `2`, so this should fail:

```bash
curl -X POST http://127.0.0.1:3000/api/v1/reservations \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "11111111-1111-4111-8111-111111111111",
    "items": [
      {
        "productId": "00000000-0000-4000-8000-000000000103",
        "quantity": 3
      }
    ]
  }'
```

Expected HTTP `409`:

```json
{
  "statusCode": 409,
  "message": "Insufficient stock"
}
```

## 8. Reservation Expiry Test

For fast testing, set this in `.env`:

```env
RESERVATION_TTL_SECONDS=20
RESERVATION_CLEANUP_INTERVAL_MS=5000
```

Restart the API, create a reservation, wait 20 seconds, then check product status. Reserved stock should return automatically.
