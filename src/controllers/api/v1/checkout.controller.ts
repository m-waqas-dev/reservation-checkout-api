import type { Request, Response } from 'express';
import { checkoutReservation } from '../../../services/reservation.service';
import { validateCheckout } from '../../../validators/checkout.validator';

export const checkoutReservationController = async (
  req: Request,
  res: Response,
) => {
  const payload = validateCheckout(req.body);
  const order = await checkoutReservation(payload);
  res.status(201).json(order);
};
