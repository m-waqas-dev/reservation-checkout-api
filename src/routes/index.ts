import { Router } from 'express';
import productRoutesV1 from './api/v1/product.routes';
import reservationRoutesV1 from './api/v1/reservation.routes';
import checkoutRoutesV1 from './api/v1/checkout.routes';

const router = Router();

router.get('/v1', (_req, res) => {
  res.json({
    success: true,
    message: 'Flash Sale Reservation API v1',
    endpoints: {
      products: '/api/v1/products',
      reservations: '/api/v1/reservations',
      checkout: '/api/v1/checkout',
      health: '/health',
      docs: '/docs',
    },
  });
});

router.use('/v1/products', productRoutesV1);
router.use('/v1/reservations', reservationRoutesV1);
router.use('/v1/checkout', checkoutRoutesV1);

export default router;
