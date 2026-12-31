import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from './auth.js';
import { config } from './config.js';
import { concentratorService } from './evolution/service.js';
import { authRouter } from './routes/auth.js';
import { chatsRouter } from './routes/chats.js';
import { instancesRouter } from './routes/instances.js';
import { settingsRouter } from './routes/settings.js';
import { webhooksRouter } from './routes/webhooks.js';
import { settingsStore } from './settingsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: true,
    credentials: true,
  },
});

io.use((socket, next) => {
  const cookies = parseCookieHeader(socket.handshake.headers.cookie);
  const session = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  if (!session) {
    next(new Error('Unauthorized'));
    return;
  }
  next();
});

io.on('connection', (socket) => {
  void concentratorService.getInstances().then((instances) => {
    socket.emit('instances:updated', {
      instances,
      health: concentratorService.getHealthStats(),
    });
  });
});

concentratorService.attachSocket(io);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '25mb' }));

// Health check endpoint (public, no sensitive data)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    demoMode: settingsStore.get().demoMode,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/instances', instancesRouter);
app.use('/api/chats', chatsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/webhooks', webhooksRouter);

// Serve built React frontend in production / Docker
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

server.listen(config.port, () => {
  const active = settingsStore.get();
  console.log(
    `[WhatsappConcentrator] Servidor escuchando en http://localhost:${config.port}`
  );
  if (active.demoMode) {
    console.log(
      '[WhatsappConcentrator] MODO DEMO activo. Podés configurar tu Evolution API v2 desde la pestaña Configuración.'
    );
  } else {
    console.log(
      `[WhatsappConcentrator] Conectado a Evolution API v2: ${active.evolutionApiUrl}`
    );
  }
});
