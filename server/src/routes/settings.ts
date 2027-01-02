import { Router } from 'express';
import {
  createSessionToken,
  requireAuth,
  SESSION_COOKIE_NAME,
} from '../auth.js';
import { config } from '../config.js';
import { EvolutionApiClient } from '../evolution/client.js';
import { concentratorService } from '../evolution/service.js';
import { settingsStore } from '../settingsStore.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/', async (_req, res) => {
  const allInstances = await concentratorService
    .getInstances(false, true)
    .catch(() => []);
  res.json({
    settings: settingsStore.getPublic(),
    allInstances,
  });
});

settingsRouter.put('/', async (req, res) => {
  try {
    const body = req.body || {};
    const patch: Record<string, unknown> = {};

    if (typeof body.evolutionApiUrl === 'string') {
      patch.evolutionApiUrl = body.evolutionApiUrl;
    }
    if (typeof body.evolutionApiKey === 'string' && body.evolutionApiKey.trim()) {
      patch.evolutionApiKey = body.evolutionApiKey;
    }
    if (body.clearApiKey === true) {
      patch.evolutionApiKey = '';
    }
    if (typeof body.demoMode === 'boolean') {
      patch.demoMode = body.demoMode;
    }
    if (body.pollIntervalMs !== undefined) {
      patch.pollIntervalMs = Number(body.pollIntervalMs);
    }
    if (typeof body.webhookSecret === 'string') {
      patch.webhookSecret = body.webhookSecret;
    }
    if (typeof body.authUsername === 'string' && body.authUsername.trim()) {
      patch.authUsername = body.authUsername.trim();
    }
    if (typeof body.authPassword === 'string' && body.authPassword.length > 0) {
      if (body.authPassword.length < 4) {
        res.status(400).json({
          error: 'La contraseña debe tener al menos 4 caracteres.',
        });
        return;
      }
      patch.authPassword = body.authPassword;
    }
    if (Array.isArray(body.hiddenInstances)) {
      patch.hiddenInstances = body.hiddenInstances;
    }
    if (Array.isArray(body.instanceOrder)) {
      patch.instanceOrder = body.instanceOrder;
    }
    if (typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim()) {
      patch.telegramBotToken = body.telegramBotToken;
    }
    if (body.clearTelegramToken === true) {
      patch.telegramBotToken = '';
    }
    if (typeof body.telegramChatId === 'string') {
      patch.telegramChatId = body.telegramChatId;
    }
    if (typeof body.alertOnDisconnect === 'boolean') {
      patch.alertOnDisconnect = body.alertOnDisconnect;
    }

    const updated = settingsStore.update(patch);

    // Refresh session cookie if username changed
    const token = createSessionToken(updated.authUsername);
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: config.sessionTtlMs,
      path: '/',
    });

    await concentratorService.reloadConfig();
    const allInstances = await concentratorService
      .getInstances(false, true)
      .catch(() => []);

    res.json({
      settings: settingsStore.getPublic(),
      health: concentratorService.getHealthStats(),
      allInstances,
    });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error ? err.message : 'Error al guardar configuración',
    });
  }
});

settingsRouter.post('/test-telegram', async (req, res) => {
  try {
    const providedToken = String(req.body?.telegramBotToken || '').trim();
    const providedChatId = String(req.body?.telegramChatId || '').trim();
    const current = settingsStore.get();
    const botToken = providedToken || current.telegramBotToken;
    const chatId = providedChatId || current.telegramChatId;

    if (!botToken || !chatId) {
      res.status(400).json({
        error: 'Completá el Bot Token y el Chat ID de Telegram para probar.',
      });
      return;
    }

    const { sendTelegramAlert } = await import('../alerts.js');
    await sendTelegramAlert(
      botToken,
      chatId,
      '✅ <b>WhatsApp Concentrator</b>\n¡Alerta de prueba recibida correctamente! Te avisaremos por acá si alguna línea de WhatsApp se desconecta.'
    );

    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo enviar el mensaje de prueba a Telegram',
    });
  }
});

settingsRouter.post('/test', async (req, res) => {
  try {
    const rawUrl = String(req.body?.evolutionApiUrl || '').trim().replace(/\/+$/, '');
    const providedKey = String(req.body?.evolutionApiKey || '').trim();
    const apiKey = providedKey || settingsStore.get().evolutionApiKey;

    if (!rawUrl) {
      res.status(400).json({ error: 'Ingresá la URL de tu Evolution API v2.' });
      return;
    }
    if (!apiKey) {
      res.status(400).json({ error: 'Ingresá la Global API Key de Evolution API.' });
      return;
    }

    const testClient = new EvolutionApiClient(rawUrl, apiKey);
    const instances = await testClient.fetchInstances();

    res.json({
      ok: true,
      instancesCount: instances.length,
      onlineCount: instances.filter((i) => i.status === 'open').length,
      instanceNames: instances.map((i) => i.name),
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con Evolution API v2',
    });
  }
});
