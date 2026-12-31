import type { Server as SocketIOServer } from 'socket.io';
import { settingsStore } from '../settingsStore.js';
import type {
  ChatMessage,
  ChatSummary,
  HealthStats,
  InstanceSummary,
  QrCodePayload,
  SendAudioInput,
  SendMediaInput,
  SendTextInput,
} from '../types.js';
import {
  EvolutionApiClient,
  normalizeMessageRecord,
  normalizeStatus,
} from './client.js';
import { MockEvolutionProvider } from './mock.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

export class ConcentratorService {
  private client: EvolutionApiClient | null = null;
  private mock: MockEvolutionProvider | null = null;
  private io: SocketIOServer | null = null;
  private instancesCache: InstanceSummary[] = [];
  private chatsCache: Map<string, ChatSummary[]> = new Map();
  private lastSyncedAt = 0;
  private pollTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.initProvider();
  }

  private initProvider(): void {
    const s = settingsStore.get();
    if (s.demoMode || !s.evolutionApiUrl) {
      this.mock = this.mock || new MockEvolutionProvider();
      this.client = null;
    } else {
      this.client = new EvolutionApiClient(s.evolutionApiUrl, s.evolutionApiKey);
      this.mock = null;
    }
  }

  async reloadConfig(): Promise<void> {
    this.instancesCache = [];
    this.chatsCache.clear();
    this.lastSyncedAt = 0;
    this.initProvider();
    this.startPolling();
    await this.syncInstances();
  }

  attachSocket(io: SocketIOServer): void {
    this.io = io;
    this.startPolling();
  }

  startPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    const { pollIntervalMs } = settingsStore.get();
    void this.syncInstances();
    this.pollTimer = setInterval(() => {
      void this.syncInstances();
    }, pollIntervalMs);
  }

  private emit(event: string, payload: unknown): void {
    this.io?.emit(event, payload);
  }

  private orderAndFilter(
    list: InstanceSummary[],
    includeHidden = false
  ): InstanceSummary[] {
    const { hiddenInstances, instanceOrder } = settingsStore.get();
    const hidden = new Set(hiddenInstances);
    const filtered = includeHidden
      ? [...list]
      : list.filter((i) => !hidden.has(i.name));

    if (instanceOrder.length === 0) return filtered;

    const orderIndex = new Map<string, number>();
    instanceOrder.forEach((name, idx) => orderIndex.set(name, idx));

    return filtered.sort((a, b) => {
      const idxA = orderIndex.get(a.name);
      const idxB = orderIndex.get(b.name);
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return 0;
    });
  }

  private emitVisibleInstances(): void {
    this.emit('instances:updated', {
      instances: this.orderAndFilter(this.instancesCache, false),
      health: this.getHealthStats(),
    });
  }

  async syncInstances(): Promise<InstanceSummary[]> {
    try {
      const fresh = this.mock
        ? await this.mock.fetchInstances()
        : await this.client!.fetchInstances();

      // Merge cached unread counts if real Evolution API does not return per-instance unread totals
      const merged = fresh.map((inst) => {
        const cachedChats = this.chatsCache.get(inst.name);
        if (cachedChats && !this.mock) {
          const unreadCount = cachedChats.reduce((sum, c) => sum + c.unreadCount, 0);
          const latestTs = cachedChats[0]?.lastMessageTimestamp || inst.lastActivityAt;
          return {
            ...inst,
            unreadCount,
            lastActivityAt: latestTs,
          };
        }
        return inst;
      });

      this.instancesCache = merged;
      this.lastSyncedAt = Date.now();
      this.emitVisibleInstances();
      return this.orderAndFilter(merged, false);
    } catch (err) {
      console.error('[ConcentratorService] Error syncing instances:', err);
      this.emitVisibleInstances();
      return this.orderAndFilter(this.instancesCache, false);
    }
  }

  async getInstances(
    forceRefresh = false,
    includeHidden = false
  ): Promise<InstanceSummary[]> {
    if (forceRefresh || this.instancesCache.length === 0) {
      await this.syncInstances();
    }
    return this.orderAndFilter(this.instancesCache, includeHidden);
  }

  getHealthStats(): HealthStats {
    const list = this.orderAndFilter(this.instancesCache, false);
    const s = settingsStore.get();
    return {
      totalInstances: list.length,
      onlineCount: list.filter((i) => i.status === 'open').length,
      connectingCount: list.filter((i) => i.status === 'connecting').length,
      offlineCount: list.filter((i) => i.status === 'close').length,
      totalUnread: list.reduce((sum, i) => sum + i.unreadCount, 0),
      demoMode: s.demoMode,
      evolutionApiUrl: s.demoMode ? null : s.evolutionApiUrl,
      lastSyncedAt: this.lastSyncedAt || Date.now(),
    };
  }

  async connectInstance(instanceName: string): Promise<QrCodePayload> {
    const qr = this.mock
      ? await this.mock.connectInstance(instanceName)
      : await this.client!.connectInstance(instanceName);
    this.emit('instance:qr', qr);
    return qr;
  }

  async simulateDemoConnect(instanceName: string): Promise<InstanceSummary | null> {
    if (!this.mock) return null;
    const updated = this.mock.simulateConnectComplete(instanceName);
    if (updated) {
      await this.syncInstances();
      this.emit('instance:connection', {
        instanceName,
        status: 'open',
      });
    }
    return updated;
  }

  async createInstance(instanceName: string, number?: string): Promise<QrCodePayload> {
    const qr = this.mock
      ? await this.mock.createInstance(instanceName, number)
      : await this.client!.createInstance(instanceName, number);
    await this.syncInstances();
    return qr;
  }

  async logoutInstance(instanceName: string): Promise<void> {
    if (this.mock) {
      await this.mock.logoutInstance(instanceName);
    } else {
      await this.client!.logoutInstance(instanceName);
    }
    await this.syncInstances();
  }

  async restartInstance(instanceName: string): Promise<void> {
    if (this.mock) {
      await this.mock.restartInstance(instanceName);
    } else {
      await this.client!.restartInstance(instanceName);
    }
    await this.syncInstances();
  }

  async configureWebhook(instanceName: string, webhookUrl: string): Promise<void> {
    if (this.mock) return;
    await this.client!.configureWebhook(instanceName, webhookUrl);
  }

  async getChats(instanceName: string): Promise<ChatSummary[]> {
    const chats = this.mock
      ? await this.mock.findChats(instanceName)
      : await this.client!.findChats(instanceName);
    this.chatsCache.set(instanceName, chats);

    // Update cached unread count for this instance
    const inst = this.instancesCache.find((i) => i.name === instanceName);
    if (inst) {
      inst.unreadCount = chats.reduce((sum, c) => sum + c.unreadCount, 0);
      if (chats[0]?.lastMessageTimestamp) {
        inst.lastActivityAt = chats[0].lastMessageTimestamp;
      }
      this.emitVisibleInstances();
    }

    return chats;
  }

  async getUnifiedInbox(): Promise<ChatSummary[]> {
    const instances = await this.getInstances();
    const online = instances.filter((i) => i.status === 'open');
    const allLists = await Promise.all(
      online.map((inst) => this.getChats(inst.name).catch(() => [] as ChatSummary[]))
    );
    const flat = allLists.flat();
    flat.sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp);
    return flat;
  }

  async getMessages(
    instanceName: string,
    remoteJid: string,
    limit = 60
  ): Promise<ChatMessage[]> {
    return this.mock
      ? this.mock.findMessages(instanceName, remoteJid)
      : this.client!.findMessages(instanceName, remoteJid, limit);
  }

  async getMediaBase64(instanceName: string, messageId: string) {
    return this.mock
      ? this.mock.getMediaBase64(instanceName, messageId)
      : this.client!.getMediaBase64(instanceName, messageId);
  }

  async markAsRead(
    instanceName: string,
    remoteJid: string,
    messageId?: string
  ): Promise<void> {
    if (this.mock) {
      await this.mock.markAsRead(instanceName, remoteJid);
    } else {
      await this.client!.markAsRead(instanceName, remoteJid, messageId);
    }

    const cached = this.chatsCache.get(instanceName);
    if (cached) {
      const chat = cached.find((c) => c.remoteJid === remoteJid);
      if (chat) chat.unreadCount = 0;
    }
    await this.syncInstances();
  }

  async sendText(input: SendTextInput): Promise<ChatMessage> {
    const msg = this.mock
      ? await this.mock.sendText(input)
      : await this.client!.sendText(input);
    this.emit('message:new', msg);
    await this.getChats(input.instanceName).catch(() => []);
    return msg;
  }

  async sendMedia(input: SendMediaInput): Promise<ChatMessage> {
    const msg = this.mock
      ? await this.mock.sendMedia(input)
      : await this.client!.sendMedia(input);
    this.emit('message:new', msg);
    await this.getChats(input.instanceName).catch(() => []);
    return msg;
  }

  async sendAudio(input: SendAudioInput): Promise<ChatMessage> {
    const msg = this.mock
      ? await this.mock.sendAudio(input)
      : await this.client!.sendAudio(input);
    this.emit('message:new', msg);
    await this.getChats(input.instanceName).catch(() => []);
    return msg;
  }

  /**
   * Handles incoming Evolution API v2 webhooks (global or per-instance).
   */
  handleEvolutionWebhook(payload: any): void {
    const rawEvent = String(payload?.event || '').toUpperCase().replace(/\./g, '_');
    const instanceName = String(payload?.instance || payload?.data?.instance || '');
    const data = payload?.data;

    if (!instanceName) return;

    if (rawEvent === 'CONNECTION_UPDATE') {
      const status = normalizeStatus(data?.state || data?.status);
      const inst = this.instancesCache.find((i) => i.name === instanceName);
      if (inst) {
        inst.status = status;
        inst.lastActivityAt = Date.now();
      }
      this.emit('instance:connection', { instanceName, status });
      this.emitVisibleInstances();
      return;
    }

    if (rawEvent === 'QRCODE_UPDATED') {
      const qrObj = data?.qrcode || data;
      const rawBase64 = qrObj?.base64 || null;
      const base64 =
        rawBase64 && !rawBase64.startsWith('data:')
          ? `data:image/png;base64,${rawBase64}`
          : rawBase64;
      this.emit('instance:qr', {
        instanceName,
        base64,
        code: qrObj?.code || null,
        pairingCode: qrObj?.pairingCode || null,
        status: 'connecting',
      } satisfies QrCodePayload);
      return;
    }

    if (rawEvent === 'MESSAGES_UPSERT') {
      const records = Array.isArray(data) ? data : data ? [data] : [];
      for (const rec of records) {
        const msg = normalizeMessageRecord(instanceName, rec);
        if (!msg.remoteJid || msg.remoteJid === 'status@broadcast') continue;
        this.emit('message:new', msg);

        // Update chat cache quickly
        const cached = this.chatsCache.get(instanceName) || [];
        const existing = cached.find((c) => c.remoteJid === msg.remoteJid);
        const preview =
          msg.text ||
          (msg.type === 'image'
            ? '📷 Imagen'
            : msg.type === 'audio'
              ? '🎤 Audio'
              : msg.type === 'video'
                ? '🎥 Video'
                : msg.type === 'document'
                  ? '📄 Documento'
                  : '[Mensaje]');
        if (existing) {
          existing.lastMessageText = preview;
          existing.lastMessageFromMe = msg.fromMe;
          existing.lastMessageTimestamp = msg.timestamp;
          existing.lastMessageType = msg.type;
          if (!msg.fromMe) existing.unreadCount += 1;
          cached.sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp);
        }
      }
      void this.syncInstances();
      return;
    }

    if (rawEvent === 'CHATS_UPSERT' || rawEvent === 'CHATS_UPDATE') {
      void this.getChats(instanceName).catch(() => []);
    }
  }
}

export const concentratorService = new ConcentratorService();
