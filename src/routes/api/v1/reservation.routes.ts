import { Router } from 'express';
import {
  cancelReservationController,
  reserveCartController,
} from '../../../controllers/api/v1/reservation.controller';
import { asyncHandler } from '../../../helpers/asyncHandler';

const router = Router();

router.post('/', asyncHandler(reserveCartController));
router.delete('/:reservationId', asyncHandler(cancelReservationController));

export default router;
