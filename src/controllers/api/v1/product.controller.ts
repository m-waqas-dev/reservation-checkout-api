import type { Request, Response } from 'express';
import { validateUuidParam } from '../../../validators/common.validator';
import { validateCreateProduct } from '../../../validators/product.validator';
import { createProduct, getProductStatus } from '../../../services/product.service';

export const createProductController = async (req: Request, res: Response) => {
  const payload = validateCreateProduct(req.body);
  const product = await createProduct(payload);
  res.status(201).json(product);
};

export const getProductStatusController = async (
  req: Request,
  res: Response,
) => {
  const productId = validateUuidParam(req.params.productId, 'productId');
  const status = await getProductStatus(productId);
  res.json(status);
};
