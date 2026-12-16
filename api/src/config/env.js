import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

const smtpPort = Number(process.env.SMTP_PORT) || 587;
const smtpSecure = process.env.SMTP_SECURE;
if (process.env.SMTP_HOST && ((smtpPort === 587 && smtpSecure === 'true')
  || (smtpPort === 465 && smtpSecure === 'false'))) {
  console.warn(`SMTP_PORT=${smtpPort} with SMTP_SECURE=${smtpSecure} will not work: `
    + 'use 465 with SMTP_SECURE=true, or 587 with SMTP_SECURE=false');
}

export const env = {
  isProduction,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/chronos',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  nagerBaseUrl: process.env.NAGER_BASE_URL || 'https://date.nager.at/api/v3',
  holidaysTimeoutMs: Number(process.env.HOLIDAYS_TIMEOUT_MS) || 5000,
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: smtpPort,
    secure: smtpSecure ? smtpSecure === 'true' : smtpPort === 465,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  mailFrom: process.env.MAIL_FROM || 'Chronos <no-reply@chronos.local>',
  authRateLimit: process.env.AUTH_RATE_LIMIT === undefined || process.env.AUTH_RATE_LIMIT === ''
    ? 10
    : Number(process.env.AUTH_RATE_LIMIT),
  emailVerification: process.env.EMAIL_VERIFICATION !== 'off',
  apiPublicUrl: process.env.API_PUBLIC_URL || `http://localhost:${Number(process.env.PORT) || 5000}`,
};
