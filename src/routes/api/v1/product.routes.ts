import { Router } from 'express';
import {
  createProductController,
  getProductStatusController,
} from '../../../controllers/api/v1/product.controller';
import { asyncHandler } from '../../../helpers/asyncHandler';

const router = Router();

router.post('/', asyncHandler(createProductController));
router.get('/:productId/status', asyncHandler(getProductStatusController));

export default router;
