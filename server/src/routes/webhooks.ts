import { Router } from 'express';
import { settingsStore } from '../settingsStore.js';
import { concentratorService } from '../evolution/service.js';

export const webhooksRouter = Router();

webhooksRouter.post('/evolution', (req, res) => {
  const { webhookSecret } = settingsStore.get();
  if (webhookSecret) {
    const provided =
      String(req.query.secret || '') ||
      String(req.headers['x-webhook-secret'] || '');
    if (provided !== webhookSecret) {
      res.status(401).json({ error: 'Webhook secret inválido' });
      return;
    }
  }

  concentratorService.handleEvolutionWebhook(req.body);
  res.json({ received: true });
});
