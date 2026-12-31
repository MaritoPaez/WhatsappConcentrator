import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from repo root first, then server directory as fallback
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

const rawEvoUrl = (process.env.EVOLUTION_API_URL || '').trim();
const rawEvoKey = (process.env.EVOLUTION_API_KEY || '').trim();
const explicitDemo = (process.env.DEMO_MODE || '').toLowerCase() === 'true';

export const config = {
  port: Number(process.env.PORT || 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  evolutionApiUrl: rawEvoUrl ? stripTrailingSlash(rawEvoUrl) : '',
  evolutionApiKey: rawEvoKey,
  demoMode: explicitDemo || !rawEvoUrl,
  pollIntervalMs: Math.max(4000, Number(process.env.POLL_INTERVAL_MS || 10000)),
  webhookSecret: (process.env.WEBHOOK_SECRET || '').trim(),
  authUsername: (process.env.AUTH_USERNAME || 'admin').trim(),
  authPassword: (process.env.AUTH_PASSWORD || 'changeme123').trim(),
  authSecret:
    (process.env.AUTH_SECRET || '').trim() ||
    'dev-whatsapp-concentrator-secret-change-me',
  cookieSecure: (process.env.COOKIE_SECURE || '').toLowerCase() === 'true',
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
};
