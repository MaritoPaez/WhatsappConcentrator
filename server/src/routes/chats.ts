import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { concentratorService } from '../evolution/service.js';

export const chatsRouter = Router();
chatsRouter.use(requireAuth);

chatsRouter.get('/unified', async (_req, res) => {
  try {
    const chats = await concentratorService.getUnifiedInbox();
    res.json({ chats });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al obtener bandeja unificada',
    });
  }
});

chatsRouter.get('/:instanceName', async (req, res) => {
  try {
    const chats = await concentratorService.getChats(req.params.instanceName);
    res.json({ chats });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al obtener chats',
    });
  }
});

chatsRouter.get('/:instanceName/:remoteJid/messages', async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 60)));
    const messages = await concentratorService.getMessages(
      req.params.instanceName,
      req.params.remoteJid,
      limit
    );
    res.json({ messages });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al obtener mensajes',
    });
  }
});

chatsRouter.get('/:instanceName/media/:messageId', async (req, res) => {
  try {
    const media = await concentratorService.getMediaBase64(
      req.params.instanceName,
      req.params.messageId
    );
    if (!media) {
      res.status(404).json({ error: 'Archivo multimedia no disponible' });
      return;
    }
    res.json(media);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al cargar multimedia',
    });
  }
});

chatsRouter.post('/:instanceName/read-all', async (req, res) => {
  try {
    await concentratorService.markAllAsRead(req.params.instanceName);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Error al marcar todos como leídos',
    });
  }
});

chatsRouter.post('/:instanceName/:remoteJid/read', async (req, res) => {
  try {
    const messageId = req.body?.messageId ? String(req.body.messageId) : undefined;
    const lastMessageTimestamp =
      typeof req.body?.lastMessageTimestamp === 'number'
        ? req.body.lastMessageTimestamp
        : undefined;
    await concentratorService.markAsRead(
      req.params.instanceName,
      req.params.remoteJid,
      messageId,
      lastMessageTimestamp
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al marcar como leído',
    });
  }
});

chatsRouter.post('/:instanceName/:remoteJid/text', async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'El mensaje no puede estar vacío' });
      return;
    }
    const message = await concentratorService.sendText({
      instanceName: req.params.instanceName,
      remoteJid: req.params.remoteJid,
      text,
    });
    res.status(201).json({ message });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al enviar mensaje',
    });
  }
});

chatsRouter.post('/:instanceName/:remoteJid/media', async (req, res) => {
  try {
    const mediatype = req.body?.mediatype as 'image' | 'video' | 'document';
    const mimetype = String(req.body?.mimetype || 'application/octet-stream');
    const media = String(req.body?.media || '');
    const caption = req.body?.caption ? String(req.body.caption) : '';
    const fileName = req.body?.fileName ? String(req.body.fileName) : 'archivo';

    if (!media || !['image', 'video', 'document'].includes(mediatype)) {
      res.status(400).json({ error: 'Datos de archivo multimedia inválidos' });
      return;
    }

    const message = await concentratorService.sendMedia({
      instanceName: req.params.instanceName,
      remoteJid: req.params.remoteJid,
      mediatype,
      mimetype,
      media,
      caption,
      fileName,
    });
    res.status(201).json({ message });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al enviar archivo',
    });
  }
});

chatsRouter.post('/:instanceName/:remoteJid/audio', async (req, res) => {
  try {
    const audio = String(req.body?.audio || '');
    if (!audio) {
      res.status(400).json({ error: 'Falta el audio en base64' });
      return;
    }

    const message = await concentratorService.sendAudio({
      instanceName: req.params.instanceName,
      remoteJid: req.params.remoteJid,
      audio,
    });
    res.status(201).json({ message });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error al enviar audio',
    });
  }
});
