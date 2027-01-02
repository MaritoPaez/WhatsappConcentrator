import type {
  AuthState,
  ChatMessage,
  ChatSummary,
  HealthStats,
  InstanceSummary,
  QrCodePayload,
} from './types';

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Error HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getMe: () => apiFetch<AuthState>('/api/auth/me'),

  login: (username: string, password: string) =>
    apiFetch<AuthState>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  getInstances: (refresh = false) =>
    apiFetch<{ instances: InstanceSummary[]; health: HealthStats }>(
      `/api/instances${refresh ? '?refresh=true' : ''}`
    ),

  createInstance: (instanceName: string, number?: string) =>
    apiFetch<{ qr: QrCodePayload }>('/api/instances', {
      method: 'POST',
      body: JSON.stringify({ instanceName, number }),
    }),

  connectInstance: (name: string) =>
    apiFetch<{ qr: QrCodePayload }>(
      `/api/instances/${encodeURIComponent(name)}/connect`
    ),

  simulateDemoConnect: (name: string) =>
    apiFetch<{ instance: InstanceSummary }>(
      `/api/instances/${encodeURIComponent(name)}/simulate-connect`,
      { method: 'POST' }
    ),

  restartInstance: (name: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/instances/${encodeURIComponent(name)}/restart`,
      { method: 'POST' }
    ),

  logoutInstance: (name: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/instances/${encodeURIComponent(name)}/logout`,
      { method: 'POST' }
    ),

  configureWebhook: (name: string, webhookUrl: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/instances/${encodeURIComponent(name)}/webhook`,
      {
        method: 'POST',
        body: JSON.stringify({ webhookUrl }),
      }
    ),

  getUnifiedInbox: () => apiFetch<{ chats: ChatSummary[] }>('/api/chats/unified'),

  getChats: (instanceName: string) =>
    apiFetch<{ chats: ChatSummary[] }>(
      `/api/chats/${encodeURIComponent(instanceName)}`
    ),

  getMessages: (instanceName: string, remoteJid: string, limit = 80) =>
    apiFetch<{ messages: ChatMessage[] }>(
      `/api/chats/${encodeURIComponent(instanceName)}/${encodeURIComponent(remoteJid)}/messages?limit=${limit}`
    ),

  getMedia: (instanceName: string, messageId: string) =>
    apiFetch<{ base64: string; mimetype: string }>(
      `/api/chats/${encodeURIComponent(instanceName)}/media/${encodeURIComponent(messageId)}`
    ),

  markAsRead: (
    instanceName: string,
    remoteJid: string,
    messageId?: string,
    lastMessageTimestamp?: number
  ) =>
    apiFetch<{ ok: boolean }>(
      `/api/chats/${encodeURIComponent(instanceName)}/${encodeURIComponent(remoteJid)}/read`,
      {
        method: 'POST',
        body: JSON.stringify({ messageId, lastMessageTimestamp }),
      }
    ),

  markAllAsRead: (instanceName: string) =>
    apiFetch<{ ok: boolean }>(
      `/api/chats/${encodeURIComponent(instanceName)}/read-all`,
      {
        method: 'POST',
      }
    ),

  sendText: (instanceName: string, remoteJid: string, text: string) =>
    apiFetch<{ message: ChatMessage }>(
      `/api/chats/${encodeURIComponent(instanceName)}/${encodeURIComponent(remoteJid)}/text`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    ),

  sendMedia: (
    instanceName: string,
    remoteJid: string,
    payload: {
      mediatype: 'image' | 'video' | 'document';
      mimetype: string;
      media: string;
      caption?: string;
      fileName?: string;
    }
  ) =>
    apiFetch<{ message: ChatMessage }>(
      `/api/chats/${encodeURIComponent(instanceName)}/${encodeURIComponent(remoteJid)}/media`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  sendAudio: (instanceName: string, remoteJid: string, audio: string) =>
    apiFetch<{ message: ChatMessage }>(
      `/api/chats/${encodeURIComponent(instanceName)}/${encodeURIComponent(remoteJid)}/audio`,
      {
        method: 'POST',
        body: JSON.stringify({ audio }),
      }
    ),

  getSettings: () =>
    apiFetch<{
      settings: import('./types').PublicSettings;
      allInstances: InstanceSummary[];
    }>('/api/settings'),

  saveSettings: (payload: {
    evolutionApiUrl?: string;
    evolutionApiKey?: string;
    clearApiKey?: boolean;
    demoMode?: boolean;
    pollIntervalMs?: number;
    webhookSecret?: string;
    authUsername?: string;
    authPassword?: string;
    hiddenInstances?: string[];
    instanceOrder?: string[];
    telegramBotToken?: string;
    clearTelegramToken?: boolean;
    telegramChatId?: string;
    alertOnDisconnect?: boolean;
  }) =>
    apiFetch<{
      settings: import('./types').PublicSettings;
      health: HealthStats;
      allInstances: InstanceSummary[];
    }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testConnection: (evolutionApiUrl: string, evolutionApiKey?: string) =>
    apiFetch<import('./types').TestConnectionResult>('/api/settings/test', {
      method: 'POST',
      body: JSON.stringify({ evolutionApiUrl, evolutionApiKey }),
    }),

  testTelegram: (telegramBotToken?: string, telegramChatId?: string) =>
    apiFetch<{ ok: boolean; error?: string }>('/api/settings/test-telegram', {
      method: 'POST',
      body: JSON.stringify({ telegramBotToken, telegramChatId }),
    }),
};
