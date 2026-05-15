import { Router } from 'express';
import { checkoutReservationController } from '../../../controllers/api/v1/checkout.controller';
import { asyncHandler } from '../../../helpers/asyncHandler';

const router = Router();

router.post('/', asyncHandler(checkoutReservationController));

export default router;
