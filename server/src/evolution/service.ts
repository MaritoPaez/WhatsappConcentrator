import type { Server as SocketIOServer } from 'socket.io';
import { readStateStore } from '../readStateStore.js';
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
  formatPhoneDisplay,
  jidToPhone,
  normalizeMessageRecord,
  normalizeStatus,
} from './client.js';
import { MockEvolutionProvider } from './mock.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

function looksLikeRawId(val: string | null | undefined): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return !/[a-zA-ZÀ-ÿ]/.test(trimmed) && trimmed.replace(/\D/g, '').length >= 10;
}

export class ConcentratorService {
  private client: EvolutionApiClient | null = null;
  private mock: MockEvolutionProvider | null = null;
  private io: SocketIOServer | null = null;
  private instancesCache: InstanceSummary[] = [];
  private chatsCache: Map<string, ChatSummary[]> = new Map();
  private contactNamesCache: Map<
    string,
    { map: Map<string, string>; fetchedAt: number }
  > = new Map();
  private groupCache: Map<string, number> = new Map();
  private lastKnownStatuses: Map<string, InstanceSummary['status']> = new Map();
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
    this.lastKnownStatuses.clear();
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

  private checkStatusTransitions(visible: InstanceSummary[]): void {
    const s = settingsStore.get();
    for (const inst of visible) {
      const prev = this.lastKnownStatuses.get(inst.name);
      this.lastKnownStatuses.set(inst.name, inst.status);

      if (!prev || prev === inst.status) continue;

      if (prev === 'open' && inst.status === 'close') {
        this.emit('instance:alert', {
          type: 'disconnect',
          instanceName: inst.name,
          phoneNumber: inst.phoneNumber,
          timestamp: Date.now(),
        });

        if (s.alertOnDisconnect && s.telegramBotToken && s.telegramChatId) {
          void import('../alerts.js').then(({ sendTelegramAlert }) =>
            sendTelegramAlert(
              s.telegramBotToken,
              s.telegramChatId,
              `🔴 <b>Línea desconectada</b>\nInstancia: <b>${inst.name}</b>${
                inst.phoneNumber ? `\nNúmero: ${inst.phoneNumber}` : ''
              }\nEntrá al concentrador para escanear el QR y reconectarla.`
            ).catch((e) =>
              console.error('[Alerts] Error enviando alerta Telegram:', e)
            )
          );
        }
      } else if (prev === 'close' && inst.status === 'open') {
        this.emit('instance:alert', {
          type: 'reconnect',
          instanceName: inst.name,
          phoneNumber: inst.phoneNumber,
          timestamp: Date.now(),
        });

        if (s.alertOnDisconnect && s.telegramBotToken && s.telegramChatId) {
          void import('../alerts.js').then(({ sendTelegramAlert }) =>
            sendTelegramAlert(
              s.telegramBotToken,
              s.telegramChatId,
              `🟢 <b>Línea reconectada</b>\nInstancia: <b>${inst.name}</b>${
                inst.phoneNumber ? `\nNúmero: ${inst.phoneNumber}` : ''
              } volvió a estar en línea.`
            ).catch(() => {})
          );
        }
      }
    }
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
    const visible = this.orderAndFilter(this.instancesCache, false);
    this.checkStatusTransitions(visible);
    this.emit('instances:updated', {
      instances: visible,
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

  private async getContactMap(
    instanceName: string,
    groupJid?: string
  ): Promise<Map<string, string>> {
    const now = Date.now();
    const TTL = 5 * 60 * 1000; // 5 minutes
    let entry = this.contactNamesCache.get(instanceName);

    if (!entry) {
      entry = { map: new Map<string, string>(), fetchedAt: 0 };
      this.contactNamesCache.set(instanceName, entry);
    }

    const setIfBetter = (key: string | null | undefined, label: string | null | undefined) => {
      if (!key || !label) return;
      const cleanKey = key.trim();
      const cleanLabel = label.trim();
      if (!cleanKey || !cleanLabel) return;
      const existing = entry!.map.get(cleanKey);
      // Always prefer a real human name over a numeric phone/LID
      if (!existing || (looksLikeRawId(existing) && !looksLikeRawId(cleanLabel))) {
        entry!.map.set(cleanKey, cleanLabel);
      }
      const bare = jidToPhone(cleanKey);
      if (bare && bare !== cleanKey) {
        const existingBare = entry!.map.get(bare);
        if (!existingBare || (looksLikeRawId(existingBare) && !looksLikeRawId(cleanLabel))) {
          entry!.map.set(bare, cleanLabel);
        }
      }
    };

    if (!this.mock && this.client && now - entry.fetchedAt > TTL) {
      entry.fetchedAt = now;
      const contacts = await this.client.findContacts(instanceName);
      for (const c of contacts) {
        const bestName =
          (!looksLikeRawId(c.name) ? c.name : null) ||
          (!looksLikeRawId(c.pushName) ? c.pushName : null) ||
          (c.remoteJid.endsWith('@s.whatsapp.net')
            ? formatPhoneDisplay(jidToPhone(c.remoteJid))
            : null);
        if (bestName) {
          setIfBetter(c.remoteJid, bestName);
          if (c.lid) setIfBetter(c.lid, bestName);
        }
      }
    }

    if (groupJid && !this.mock && this.client) {
      const gKey = `${instanceName}::${groupJid}`;
      const lastGroupFetch = this.groupCache.get(gKey) || 0;
      if (now - lastGroupFetch > TTL) {
        this.groupCache.set(gKey, now);
        const participants = await this.client.findGroupParticipants(
          instanceName,
          groupJid
        );
        for (const p of participants) {
          // Cross-reference phone/jid with already-known contact names
          const phoneJid =
            p.phoneNumber ||
            (p.jid && p.jid.endsWith('@s.whatsapp.net') ? p.jid : null) ||
            (p.id && p.id.endsWith('@s.whatsapp.net') ? p.id : null);
          const phoneBare = phoneJid ? jidToPhone(phoneJid) : '';

          const knownByPhone =
            (phoneJid ? entry.map.get(phoneJid) : undefined) ||
            (phoneBare ? entry.map.get(phoneBare) : undefined);

          const bestName =
            (!looksLikeRawId(p.name) ? p.name : null) ||
            (!looksLikeRawId(p.pushName) ? p.pushName : null) ||
            (knownByPhone && !looksLikeRawId(knownByPhone) ? knownByPhone : null) ||
            (phoneBare ? formatPhoneDisplay(phoneBare) : null);

          if (bestName) {
            setIfBetter(p.id, bestName);
            setIfBetter(p.jid, bestName);
            setIfBetter(p.lid, bestName);
            setIfBetter(p.phoneNumber, bestName);
          }
        }
      }
    }

    return entry.map;
  }

  private resolveSenderName(
    map: Map<string, string>,
    msg: ChatMessage
  ): string | null {
    if (msg.pushName && !looksLikeRawId(msg.pushName)) {
      return msg.pushName;
    }

    const candidates = [
      msg.participant,
      msg.participant ? jidToPhone(msg.participant) : null,
      msg.participantAlt,
      msg.participantAlt ? jidToPhone(msg.participantAlt) : null,
      msg.pushName,
    ].filter((x): x is string => Boolean(x));

    for (const c of candidates) {
      const hit = map.get(c);
      if (hit && !looksLikeRawId(hit)) return hit;
    }

    for (const c of candidates) {
      const hit = map.get(c);
      if (hit) return hit;
    }

    // Fallback to formatted phone if participantAlt or participant is a real phone JID
    const phoneJid =
      (msg.participantAlt && msg.participantAlt.endsWith('@s.whatsapp.net')
        ? msg.participantAlt
        : null) ||
      (msg.participant && msg.participant.endsWith('@s.whatsapp.net')
        ? msg.participant
        : null);
    if (phoneJid) {
      return formatPhoneDisplay(jidToPhone(phoneJid));
    }

    return msg.pushName || (msg.participant ? jidToPhone(msg.participant) : null);
  }

  async getChats(instanceName: string): Promise<ChatSummary[]> {
    const rawChats = this.mock
      ? await this.mock.findChats(instanceName)
      : await this.client!.findChats(instanceName);

    const contactMap = this.mock
      ? new Map<string, string>()
      : await this.getContactMap(instanceName);

    const chats = rawChats.map((c) => {
      const watermark = readStateStore.getReadWatermark(instanceName, c.remoteJid);
      const isRead =
        c.lastMessageFromMe ||
        (watermark > 0 && c.lastMessageTimestamp <= watermark);

      let displayName = c.name;
      if (looksLikeRawId(displayName)) {
        const resolved =
          contactMap.get(c.remoteJid) || contactMap.get(jidToPhone(c.remoteJid));
        if (resolved && !looksLikeRawId(resolved)) {
          displayName = resolved;
        }
      }

      return {
        ...c,
        name: displayName,
        unreadCount: isRead ? 0 : c.unreadCount,
      };
    });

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
    const messages = this.mock
      ? await this.mock.findMessages(instanceName, remoteJid)
      : await this.client!.findMessages(instanceName, remoteJid, limit);

    if (this.mock || !remoteJid.endsWith('@g.us')) {
      return messages;
    }

    const contactMap = await this.getContactMap(instanceName, remoteJid);

    // Learn any real pushNames present inside this group's own message history
    for (const m of messages) {
      if (!m.fromMe && m.pushName && !looksLikeRawId(m.pushName)) {
        if (m.participant) {
          contactMap.set(m.participant, m.pushName);
          contactMap.set(jidToPhone(m.participant), m.pushName);
        }
        if (m.participantAlt) {
          contactMap.set(m.participantAlt, m.pushName);
          contactMap.set(jidToPhone(m.participantAlt), m.pushName);
        }
      }
    }

    return messages.map((m) => {
      if (m.fromMe) return m;
      const resolvedName = this.resolveSenderName(contactMap, m);
      // Also resolve @123456789012345 mentions in text when known
      const resolvedText = m.text
        ? m.text.replace(/@(\d{10,18})\b/g, (full, digits: string) => {
            const hit =
              contactMap.get(digits) ||
              contactMap.get(`${digits}@lid`) ||
              contactMap.get(`${digits}@s.whatsapp.net`);
            return hit ? `@${hit}` : full;
          })
        : m.text;

      return {
        ...m,
        pushName: resolvedName,
        text: resolvedText,
      };
    });
  }

  async getMediaBase64(instanceName: string, messageId: string) {
    return this.mock
      ? this.mock.getMediaBase64(instanceName, messageId)
      : this.client!.getMediaBase64(instanceName, messageId);
  }

  async markAsRead(
    instanceName: string,
    remoteJid: string,
    messageId?: string,
    lastMessageTimestamp?: number
  ): Promise<void> {
    readStateStore.markChatRead(instanceName, remoteJid, lastMessageTimestamp);

    if (this.mock) {
      await this.mock.markAsRead(instanceName, remoteJid);
    } else if (messageId) {
      await this.client!.markAsRead(instanceName, remoteJid, messageId);
    }

    const cached = this.chatsCache.get(instanceName);
    if (cached) {
      const chat = cached.find((c) => c.remoteJid === remoteJid);
      if (chat) chat.unreadCount = 0;
    }
    const inst = this.instancesCache.find((i) => i.name === instanceName);
    if (inst && cached) {
      inst.unreadCount = cached.reduce((sum, c) => sum + c.unreadCount, 0);
    }
    this.emitVisibleInstances();
  }

  async markAllAsRead(instanceName: string): Promise<void> {
    const cached = this.chatsCache.get(instanceName) || [];
    const maxTs = cached.reduce(
      (max, c) => Math.max(max, c.lastMessageTimestamp || 0),
      Date.now()
    );
    readStateStore.markInstanceAllRead(instanceName, maxTs);

    for (const c of cached) {
      c.unreadCount = 0;
    }
    const inst = this.instancesCache.find((i) => i.name === instanceName);
    if (inst) {
      inst.unreadCount = 0;
    }
    this.emitVisibleInstances();
  }

  async sendText(input: SendTextInput): Promise<ChatMessage> {
    const msg = this.mock
      ? await this.mock.sendText(input)
      : await this.client!.sendText(input);
    readStateStore.markChatRead(input.instanceName, input.remoteJid, msg.timestamp);
    this.emit('message:new', msg);
    await this.getChats(input.instanceName).catch(() => []);
    return msg;
  }

  async sendMedia(input: SendMediaInput): Promise<ChatMessage> {
    const msg = this.mock
      ? await this.mock.sendMedia(input)
      : await this.client!.sendMedia(input);
    readStateStore.markChatRead(input.instanceName, input.remoteJid, msg.timestamp);
    this.emit('message:new', msg);
    await this.getChats(input.instanceName).catch(() => []);
    return msg;
  }

  async sendAudio(input: SendAudioInput): Promise<ChatMessage> {
    const msg = this.mock
      ? await this.mock.sendAudio(input)
      : await this.client!.sendAudio(input);
    readStateStore.markChatRead(input.instanceName, input.remoteJid, msg.timestamp);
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
