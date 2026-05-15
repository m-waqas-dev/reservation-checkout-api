export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'Flash Sale Reservation API',
    version: '1.0.0',
    description:
      'Node.js + Express + TypeScript API using Prisma/Supabase Postgres for durable data and Redis WATCH/MULTI transactions for flash-sale reservations.',
  },
  servers: [
    {
      url: 'http://127.0.0.1:3000',
      description: 'Local server',
    },
  ],
  tags: [
    { name: 'Health' },
    { name: 'Products' },
    { name: 'Reservations' },
    { name: 'Checkout' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        responses: {
          200: {
            description: 'API is running',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthResponse' },
              },
            },
          },
        },
      },
    },
    '/api/v1/products': {
      post: {
        tags: ['Products'],
        summary: 'Create product',
        description:
          'Creates a durable product row and initializes Redis stock counters.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateProductRequest' },
              examples: {
                seededLikeProduct: {
                  value: {
                    name: 'Gaming Mouse',
                    totalStock: 10,
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Product created',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Product' },
              },
            },
          },
          400: { $ref: '#/components/responses/BadRequest' },
          429: { $ref: '#/components/responses/TooManyRequests' },
          500: { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/products/{productId}/status': {
      get: {
        tags: ['Products'],
        summary: 'Get product stock status',
        description:
          'Returns total, sold, reserved, and available stock. Expired reservations are cleaned before status is returned.',
        parameters: [
          { $ref: '#/components/parameters/ProductId' },
        ],
        responses: {
          200: {
            description: 'Product stock status',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ProductStatus' },
                examples: {
                  seededHeadphones: {
                    value: {
                      productId: '00000000-0000-4000-8000-000000000101',
                      totalStock: 5,
                      soldStock: 0,
                      reservedStock: 0,
                      availableStock: 5,
                    },
                  },
                },
              },
            },
          },
          400: { $ref: '#/components/responses/BadRequest' },
          404: { $ref: '#/components/responses/NotFound' },
          429: { $ref: '#/components/responses/TooManyRequests' },
          500: { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/reservations': {
      post: {
        tags: ['Reservations'],
        summary: 'Reserve cart items',
        description:
          'Atomically reserves one or more products for a user. Multi-item requests are all-or-nothing.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ReserveCartRequest' },
              examples: {
                singleProduct: {
                  value: {
                    userId: '11111111-1111-4111-8111-111111111111',
                    items: [
                      {
                        productId: '00000000-0000-4000-8000-000000000101',
                        quantity: 2,
                      },
                    ],
                  },
                },
                multipleProducts: {
                  value: {
                    userId: '22222222-2222-4222-8222-222222222222',
                    items: [
                      {
                        productId: '00000000-0000-4000-8000-000000000102',
                        quantity: 1,
                      },
                      {
                        productId: '00000000-0000-4000-8000-000000000103',
                        quantity: 1,
                      },
                    ],
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Reservation created',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Reservation' },
              },
            },
          },
          400: { $ref: '#/components/responses/BadRequest' },
          404: { $ref: '#/components/responses/NotFound' },
          409: {
            description: 'Insufficient stock',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ErrorResponse' },
                example: {
                  statusCode: 409,
                  message: 'Insufficient stock',
                  details: {
                    productId: '00000000-0000-4000-8000-000000000103',
                    available: 2,
                  },
                  timestamp: '2026-05-15T06:00:00.000Z',
                },
              },
            },
          },
          429: { $ref: '#/components/responses/TooManyRequests' },
          500: { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/reservations/{reservationId}': {
      delete: {
        tags: ['Reservations'],
        summary: 'Cancel reservation',
        description:
          'Cancels a reservation before checkout or expiry and returns reserved stock to availability.',
        parameters: [
          { $ref: '#/components/parameters/ReservationId' },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UserRequest' },
              example: {
                userId: '22222222-2222-4222-8222-222222222222',
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Reservation cancelled',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CancelReservationResponse' },
              },
            },
          },
          400: { $ref: '#/components/responses/BadRequest' },
          404: { $ref: '#/components/responses/NotFound' },
          429: { $ref: '#/components/responses/TooManyRequests' },
          500: { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/checkout': {
      post: {
        tags: ['Checkout'],
        summary: 'Checkout reservation',
        description:
          'Finalizes a valid reservation into an order. Redis stock counters are atomically moved from reserved to sold, then Prisma writes the order.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CheckoutRequest' },
              example: {
                userId: '11111111-1111-4111-8111-111111111111',
                reservationId: '33333333-3333-4333-8333-333333333333',
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Order created',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Order' },
              },
            },
          },
          400: { $ref: '#/components/responses/BadRequest' },
          404: { $ref: '#/components/responses/NotFound' },
          429: { $ref: '#/components/responses/TooManyRequests' },
          500: { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
  },
  components: {
    parameters: {
      ProductId: {
        name: 'productId',
        in: 'path',
        required: true,
        schema: {
          type: 'string',
          format: 'uuid',
          example: '00000000-0000-4000-8000-000000000101',
        },
      },
      ReservationId: {
        name: 'reservationId',
        in: 'path',
        required: true,
        schema: {
          type: 'string',
          format: 'uuid',
        },
      },
    },
    responses: {
      BadRequest: {
        description: 'Validation error',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
          },
        },
      },
      NotFound: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
          },
        },
      },
      TooManyRequests: {
        description: 'Rate limit exceeded',
      },
      InternalServerError: {
        description: 'Unexpected server error',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
          },
        },
      },
    },
    schemas: {
      HealthResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'ok' },
        },
      },
      CreateProductRequest: {
        type: 'object',
        required: ['name', 'totalStock'],
        properties: {
          name: { type: 'string', maxLength: 120, example: 'Gaming Mouse' },
          totalStock: { type: 'integer', minimum: 1, example: 10 },
        },
      },
      Product: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            example: '00000000-0000-4000-8000-000000000101',
          },
          name: { type: 'string', example: 'Flash Deal Headphones' },
          totalStock: { type: 'integer', example: 5 },
          soldStock: { type: 'integer', example: 0 },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      ProductStatus: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            format: 'uuid',
            example: '00000000-0000-4000-8000-000000000101',
          },
          totalStock: { type: 'integer', example: 5 },
          soldStock: { type: 'integer', example: 0 },
          reservedStock: { type: 'integer', example: 2 },
          availableStock: { type: 'integer', example: 3 },
        },
      },
      ReserveCartRequest: {
        type: 'object',
        required: ['userId', 'items'],
        properties: {
          userId: {
            type: 'string',
            format: 'uuid',
            example: '11111111-1111-4111-8111-111111111111',
          },
          items: {
            type: 'array',
            minItems: 1,
            items: { $ref: '#/components/schemas/ReservationRequestItem' },
          },
        },
      },
      ReservationRequestItem: {
        type: 'object',
        required: ['productId', 'quantity'],
        properties: {
          productId: {
            type: 'string',
            format: 'uuid',
            example: '00000000-0000-4000-8000-000000000101',
          },
          quantity: {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            example: 2,
          },
        },
      },
      Reservation: {
        type: 'object',
        properties: {
          reservationId: {
            type: 'string',
            format: 'uuid',
          },
          userId: {
            type: 'string',
            format: 'uuid',
            example: '11111111-1111-4111-8111-111111111111',
          },
          expiresAt: {
            type: 'string',
            format: 'date-time',
          },
          items: {
            type: 'array',
            items: { $ref: '#/components/schemas/ReservationRequestItem' },
          },
        },
      },
      UserRequest: {
        type: 'object',
        required: ['userId'],
        properties: {
          userId: {
            type: 'string',
            format: 'uuid',
            example: '22222222-2222-4222-8222-222222222222',
          },
        },
      },
      CancelReservationResponse: {
        type: 'object',
        properties: {
          reservationId: { type: 'string', format: 'uuid' },
          status: { type: 'string', example: 'cancelled' },
        },
      },
      CheckoutRequest: {
        type: 'object',
        required: ['userId', 'reservationId'],
        properties: {
          userId: {
            type: 'string',
            format: 'uuid',
            example: '11111111-1111-4111-8111-111111111111',
          },
          reservationId: {
            type: 'string',
            format: 'uuid',
          },
        },
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          userId: {
            type: 'string',
            format: 'uuid',
            example: '11111111-1111-4111-8111-111111111111',
          },
          reservationId: { type: 'string', format: 'uuid' },
          createdAt: { type: 'string', format: 'date-time' },
          items: {
            type: 'array',
            items: { $ref: '#/components/schemas/OrderItem' },
          },
        },
      },
      OrderItem: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          productId: {
            type: 'string',
            format: 'uuid',
            example: '00000000-0000-4000-8000-000000000101',
          },
          quantity: { type: 'integer', example: 2 },
          orderId: { type: 'string', format: 'uuid' },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          statusCode: { type: 'integer', example: 400 },
          message: { type: 'string', example: 'userId must be a valid UUID' },
          details: { type: 'object', nullable: true },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
};
