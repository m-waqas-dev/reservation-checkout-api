import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../helpers/httpError';

export const errorMiddleware = (
  error: Error | HttpError,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const statusCode = error instanceof HttpError ? error.statusCode : 500;
  res.status(statusCode).json({
    statusCode,
    message: error.message ?? 'Internal server error',
    details: error instanceof HttpError ? error.details : undefined,
    timestamp: new Date().toISOString(),
  });
};
