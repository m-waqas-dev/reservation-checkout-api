import { HttpError } from '../helpers/httpError';
import { isUuid } from '../utils/uuid';

export const validateUuidParam = (value: unknown, name: string): string => {
  if (!isUuid(value)) {
    throw new HttpError(400, `${name} must be a valid UUID`);
  }

  return value;
};

export const validateUserIdBody = (body: unknown): string => {
  const payload = body as { userId?: unknown } | null;
  if (!payload || !isUuid(payload.userId)) {
    throw new HttpError(400, 'userId must be a valid UUID');
  }

  return payload.userId;
};
