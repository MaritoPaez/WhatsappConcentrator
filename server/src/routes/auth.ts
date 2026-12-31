import { Router } from 'express';
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyCredentials,
  verifySessionToken,
} from '../auth.js';
import { config } from '../config.js';
import { settingsStore } from '../settingsStore.js';

export const authRouter = Router();

authRouter.get('/me', (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = verifySessionToken(token);
  const { demoMode } = settingsStore.get();
  if (!session) {
    res.json({
      authenticated: false,
      demoMode,
    });
    return;
  }
  res.json({
    authenticated: true,
    username: session.u,
    demoMode,
  });
});

authRouter.post('/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!verifyCredentials(username, password)) {
    res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    return;
  }

  const token = createSessionToken(username);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.sessionTtlMs,
    path: '/',
  });

  res.json({
    authenticated: true,
    username,
    demoMode: settingsStore.get().demoMode,
  });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});
