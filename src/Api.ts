import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { apiLimiter } from './middlwares/rateLimit.middleware';
import { errorMiddleware } from './middlwares/error.middleware';
import routes from './routes';
import { swaggerDocument } from './utils/swagger';

export const createApi = () => {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(apiLimiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
  app.use('/api', routes);

  app.use(errorMiddleware);

  return app;
};
