import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { settingsStore } from '../settingsStore.js';
import { concentratorService } from '../evolution/service.js';

export const instancesRouter = Router();
instancesRouter.use(requireAuth);

instancesRouter.get('/', async (req, res) => {
  try {
    const refresh = req.query.refresh === 'true';
    const includeHidden = req.query.includeHidden === 'true';
    const instances = await concentratorService.getInstances(
      refresh,
      includeHidden
    );
    const health = concentratorService.getHealthStats();
    res.json({ instances, health });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al obtener instancias',
    });
  }
});

instancesRouter.post('/', async (req, res) => {
  try {
    const instanceName = String(req.body?.instanceName || '').trim();
    const number = req.body?.number ? String(req.body.number).trim() : undefined;

    if (!instanceName || !/^[a-zA-Z0-9_-]{2,40}$/.test(instanceName)) {
      res.status(400).json({
        error:
          'El nombre de la instancia debe tener entre 2 y 40 caracteres (letras, números, guiones o guion bajo).',
      });
      return;
    }

    const qr = await concentratorService.createInstance(instanceName, number);
    res.status(201).json({ qr });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al crear instancia',
    });
  }
});

instancesRouter.get('/:name/connect', async (req, res) => {
  try {
    const qr = await concentratorService.connectInstance(req.params.name);
    res.json({ qr });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al generar QR',
    });
  }
});

instancesRouter.post('/:name/simulate-connect', async (req, res) => {
  if (!settingsStore.get().demoMode) {
    res.status(400).json({ error: 'Disponible solo en modo demo' });
    return;
  }
  const updated = await concentratorService.simulateDemoConnect(req.params.name);
  if (!updated) {
    res.status(404).json({ error: 'Instancia no encontrada' });
    return;
  }
  res.json({ instance: updated });
});

instancesRouter.post('/:name/restart', async (req, res) => {
  try {
    await concentratorService.restartInstance(req.params.name);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al reiniciar instancia',
    });
  }
});

instancesRouter.post('/:name/logout', async (req, res) => {
  try {
    await concentratorService.logoutInstance(req.params.name);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al desconectar instancia',
    });
  }
});

instancesRouter.post('/:name/webhook', async (req, res) => {
  try {
    const webhookUrl = String(req.body?.webhookUrl || '').trim();
    if (!webhookUrl) {
      res.status(400).json({ error: 'Falta webhookUrl' });
      return;
    }
    await concentratorService.configureWebhook(req.params.name, webhookUrl);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al configurar webhook',
    });
  }
});
