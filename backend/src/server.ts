import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { openDatabase } from '../db/index.js';
import { env } from './config/env.js';
import { buildApiRouter } from './routes/index.js';
import { buildPublicSeoRouter } from './routes/adminPhaseE.js';
import { createSeoPrerenderMiddleware } from './middleware/seoPrerender.js';

const db = openDatabase(env.databasePath);
const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(
  express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      (req as express.Request).rawBody = buf.toString('utf8');
    },
  }),
);

// Rate limiting on API routes
app.use(
  '/api/v1',
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down.' } },
  }),
);

app.use(createSeoPrerenderMiddleware(db));
app.use('/', buildPublicSeoRouter(db));
app.use('/api/v1', buildApiRouter(db));

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[server-error]', err.message);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error.' } });
});

app.listen(env.port, () => {
  console.info(`PayNest API running on http://localhost:${env.port}/api/v1`);
});
