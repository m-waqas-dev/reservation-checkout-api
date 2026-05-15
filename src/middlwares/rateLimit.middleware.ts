import rateLimit from 'express-rate-limit';
import { env } from '../configs/env.config';

export const apiLimiter = rateLimit({
  windowMs: env.throttleWindowMs,
  limit: env.throttleLimit,
  standardHeaders: true,
  legacyHeaders: false,
});
