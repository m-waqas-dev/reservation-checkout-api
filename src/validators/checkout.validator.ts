import { HttpError } from '../helpers/httpError';
import type { CheckoutPayload } from '../types/api.types';
import { isUuid } from '../utils/uuid';

export const validateCheckout = (body: unknown): CheckoutPayload => {
  const payload = body as { userId?: unknown; reservationId?: unknown } | null;
  if (!payload || !isUuid(payload.userId)) {
    throw new HttpError(400, 'userId must be a valid UUID');
  }

  if (!isUuid(payload.reservationId)) {
    throw new HttpError(400, 'reservationId must be a valid UUID');
  }

  return {
    userId: payload.userId,
    reservationId: payload.reservationId,
  };
};
