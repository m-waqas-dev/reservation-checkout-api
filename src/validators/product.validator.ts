import { HttpError } from '../helpers/httpError';
import type { CreateProductPayload } from '../types/api.types';

export const validateCreateProduct = (body: unknown): CreateProductPayload => {
  const payload = body as { name?: unknown; totalStock?: unknown } | null;
  const name = typeof payload?.name === 'string' ? payload.name.trim() : '';
  const totalStock = Number(payload?.totalStock);

  if (!name || name.length > 120) {
    throw new HttpError(400, 'name is required and must be 120 characters or fewer');
  }

  if (!Number.isInteger(totalStock) || totalStock < 1) {
    throw new HttpError(400, 'totalStock must be an integer greater than 0');
  }

  return { name, totalStock };
};
