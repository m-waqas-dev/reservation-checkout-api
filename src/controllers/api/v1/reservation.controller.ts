import type { Request, Response } from 'express';
import { validateUuidParam, validateUserIdBody } from '../../../validators/common.validator';
import { validateReserveCart } from '../../../validators/reservation.validator';
import {
  cancelReservation,
  reserveCart,
} from '../../../services/reservation.service';

export const reserveCartController = async (req: Request, res: Response) => {
  const payload = validateReserveCart(req.body);
  const reservation = await reserveCart(payload);
  res.status(201).json(reservation);
};

export const cancelReservationController = async (
  req: Request,
  res: Response,
) => {
  const reservationId = validateUuidParam(
    req.params.reservationId,
    'reservationId',
  );
  const userId = validateUserIdBody(req.body);
  const result = await cancelReservation(reservationId, userId);
  res.json(result);
};
