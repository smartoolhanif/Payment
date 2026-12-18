import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  databasePath: process.env.DATABASE_PATH ?? './data/paynest.sqlite',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  appPublicUrl: process.env.APP_PUBLIC_URL ?? 'http://localhost:3000',
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16 ? process.env.JWT_SECRET : fallbackJwtSecret,
};
