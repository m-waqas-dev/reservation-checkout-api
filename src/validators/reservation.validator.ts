import { HttpError } from '../helpers/httpError';
import type { ReserveCartPayload, ReservationRequestItem } from '../types/api.types';
import { isUuid } from '../utils/uuid';

export const validateReserveCart = (body: unknown): ReserveCartPayload => {
  const payload = body as { userId?: unknown; items?: unknown } | null;
  if (!payload || !isUuid(payload.userId)) {
    throw new HttpError(400, 'userId must be a valid UUID');
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new HttpError(400, 'items must contain at least one item');
  }

  const items: ReservationRequestItem[] = payload.items.map((rawItem, index) => {
    const item = rawItem as { productId?: unknown; quantity?: unknown } | null;
    const quantity = Number(item?.quantity);
    if (!isUuid(item?.productId)) {
      throw new HttpError(400, `items[${index}].productId must be a valid UUID`);
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new HttpError(
        400,
        `items[${index}].quantity must be an integer from 1 to 50`,
      );
    }

    return { productId: item.productId, quantity };
  });

  return { userId: payload.userId, items };
};
