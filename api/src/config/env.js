import 'dotenv/config';

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

export const env = {
  isProduction,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/chronos',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Public holidays API (no key needed). Tests point it at a local fake server.
  nagerBaseUrl: process.env.NAGER_BASE_URL || 'https://date.nager.at/api/v3',
  holidaysTimeoutMs: Number(process.env.HOLIDAYS_TIMEOUT_MS) || 5000,
};
