import type {
  ChatMessage,
  ChatSummary,
  InstanceStatus,
  InstanceSummary,
  MessageType,
  QrCodePayload,
  SendAudioInput,
  SendMediaInput,
  SendTextInput,
} from '../types.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function normalizeStatus(raw: unknown): InstanceStatus {
  const s = String(raw || '').toLowerCase();
  if (s === 'open' || s === 'connected') return 'open';
  if (s === 'connecting' || s === 'qr' || s === 'pairing') return 'connecting';
  return 'close';
}

export function jidToPhone(jid: string | null | undefined): string {
  if (!jid) return '';
  const cleaned = jid.split('@')[0].split(':')[0];
  return cleaned;
}

export function formatPhoneDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return `+${digits}`;
}

export function extractMessageContent(msgObj: any): {
  text: string;
  type: MessageType;
  hasMedia: boolean;
  mediaMimetype: string | null;
  mediaFileName: string | null;
} {
  if (!msgObj || typeof msgObj !== 'object') {
    return {
      text: '',
      type: 'unknown',
      hasMedia: false,
      mediaMimetype: null,
      mediaFileName: null,
    };
  }

  // Unwrap ephemeral / viewOnce / documentWithCaption containers
  const inner =
    msgObj.ephemeralMessage?.message ||
    msgObj.viewOnceMessage?.message ||
    msgObj.viewOnceMessageV2?.message ||
    msgObj.documentWithCaptionMessage?.message ||
    msgObj;

  if (typeof inner.conversation === 'string') {
    return {
      text: inner.conversation,
      type: 'text',
      hasMedia: false,
      mediaMimetype: null,
      mediaFileName: null,
    };
  }

  if (inner.extendedTextMessage?.text) {
    return {
      text: String(inner.extendedTextMessage.text),
      type: 'text',
      hasMedia: false,
      mediaMimetype: null,
      mediaFileName: null,
    };
  }

  if (inner.imageMessage) {
    return {
      text: inner.imageMessage.caption || '',
      type: 'image',
      hasMedia: true,
      mediaMimetype: inner.imageMessage.mimetype || 'image/jpeg',
      mediaFileName: null,
    };
  }

  if (inner.audioMessage) {
    return {
      text: '',
      type: 'audio',
      hasMedia: true,
      mediaMimetype: inner.audioMessage.mimetype || 'audio/ogg',
      mediaFileName: null,
    };
  }

  if (inner.videoMessage) {
    return {
      text: inner.videoMessage.caption || '',
      type: 'video',
      hasMedia: true,
      mediaMimetype: inner.videoMessage.mimetype || 'video/mp4',
      mediaFileName: null,
    };
  }

  if (inner.documentMessage) {
    return {
      text: inner.documentMessage.caption || '',
      type: 'document',
      hasMedia: true,
      mediaMimetype: inner.documentMessage.mimetype || 'application/octet-stream',
      mediaFileName: inner.documentMessage.fileName || inner.documentMessage.title || 'documento',
    };
  }

  if (inner.stickerMessage) {
    return {
      text: '',
      type: 'sticker',
      hasMedia: true,
      mediaMimetype: inner.stickerMessage.mimetype || 'image/webp',
      mediaFileName: null,
    };
  }

  if (inner.buttonsResponseMessage?.selectedDisplayText) {
    return {
      text: inner.buttonsResponseMessage.selectedDisplayText,
      type: 'text',
      hasMedia: false,
      mediaMimetype: null,
      mediaFileName: null,
    };
  }

  if (inner.listResponseMessage?.title) {
    return {
      text: inner.listResponseMessage.title,
      type: 'text',
      hasMedia: false,
      mediaMimetype: null,
      mediaFileName: null,
    };
  }

  if (inner.reactionMessage?.text) {
    return {
      text: `Reaccionó con ${inner.reactionMessage.text}`,
      type: 'text',
      hasMedia: false,
      mediaMimetype: null,
      mediaFileName: null,
    };
  }

  return {
    text: '[Mensaje no soportado]',
    type: 'unknown',
    hasMedia: false,
    mediaMimetype: null,
    mediaFileName: null,
  };
}

export function normalizeTimestamp(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'string') {
    const asNum = Number(ts);
    if (!Number.isNaN(asNum)) {
      return asNum < 1e12 ? asNum * 1000 : asNum;
    }
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  if (typeof ts === 'number') {
    return ts < 1e12 ? ts * 1000 : ts;
  }
  if (typeof ts === 'object' && ts !== null && 'low' in ts) {
    const low = Number((ts as { low: number }).low);
    return low < 1e12 ? low * 1000 : low;
  }
  return Date.now();
}

export function normalizeMessageRecord(instanceName: string, raw: any): ChatMessage {
  const key = raw.key || {};
  const remoteJid = String(key.remoteJid || raw.remoteJid || '');
  const id = String(key.id || raw.id || `${Date.now()}-${Math.random()}`);
  const fromMe = Boolean(key.fromMe ?? raw.fromMe ?? false);
  const extracted = extractMessageContent(raw.message || raw);
  const ts = normalizeTimestamp(raw.messageTimestamp || raw.timestamp || raw.createdAt);

  let status: ChatMessage['status'] = 'SERVER_ACK';
  const rawStatus = String(raw.status || '').toUpperCase();
  if (rawStatus === 'READ' || rawStatus === 'PLAYED') status = 'READ';
  else if (rawStatus === 'DELIVERY_ACK') status = 'DELIVERY_ACK';
  else if (rawStatus === 'PENDING') status = 'PENDING';
  else if (rawStatus === 'ERROR') status = 'ERROR';

  const participant = key.participant || raw.participant || null;
  const participantAlt = key.participantAlt || raw.participantAlt || null;

  return {
    id,
    instanceName,
    remoteJid,
    fromMe,
    pushName: raw.pushName || null,
    participant: participant ? String(participant) : null,
    participantAlt: participantAlt ? String(participantAlt) : null,
    text: extracted.text,
    type: extracted.type,
    timestamp: ts,
    status,
    mediaUrl: raw.mediaUrl || null,
    mediaMimetype: extracted.mediaMimetype,
    mediaFileName: extracted.mediaFileName,
    hasMedia: extracted.hasMedia,
    rawKey: {
      id,
      remoteJid,
      fromMe,
      ...(participant ? { participant: String(participant) } : {}),
    },
  };
}

export class EvolutionApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string
  ) {}

  private async request<T>(
    method: string,
    endpoint: string,
    body?: unknown
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      apikey: this.apiKey,
      'Content-Type': 'application/json',
    };

    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      throw new Error(
        `Evolution API ${method} ${endpoint} falló (${res.status}): ${errorText.slice(0, 300)}`
      );
    }

    const text = await res.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  }

  async fetchInstances(): Promise<InstanceSummary[]> {
    const data = await this.request<any[]>('GET', '/instance/fetchInstances');
    if (!Array.isArray(data)) return [];

    return data.map((item) => {
      // Evolution v2 returns flat objects; older/wrapped formats may nest under .instance
      const inst = item.instance || item;
      const name = String(inst.name || inst.instanceName || '');
      const ownerJid = inst.ownerJid || inst.owner || null;
      const phone = jidToPhone(ownerJid || inst.number);

      return {
        id: String(inst.id || name),
        name,
        status: normalizeStatus(inst.connectionStatus || inst.status || inst.state),
        phoneNumber: phone ? formatPhoneDisplay(phone) : null,
        ownerJid,
        profileName: inst.profileName || null,
        profilePicUrl: inst.profilePicUrl || inst.profilePictureUrl || null,
        unreadCount: 0,
        chatsCount: Number(item._count?.Chat ?? inst._count?.Chat ?? 0),
        messagesCount: Number(item._count?.Message ?? inst._count?.Message ?? 0),
        lastActivityAt: inst.updatedAt ? normalizeTimestamp(inst.updatedAt) : null,
        integration: String(inst.integration || 'WHATSAPP-BAILEYS'),
      };
    }).filter((i) => Boolean(i.name));
  }

  async connectInstance(instanceName: string): Promise<QrCodePayload> {
    const data = await this.request<any>(
      'GET',
      `/instance/connect/${encodeURIComponent(instanceName)}`
    );

    // If already connected, Evolution returns { instance: { state: 'open' } }
    if (data?.instance?.state === 'open') {
      return {
        instanceName,
        base64: null,
        code: null,
        pairingCode: null,
        status: 'open',
      };
    }

    const rawBase64 = data?.base64 || data?.qrcode?.base64 || null;
    const base64 =
      rawBase64 && !rawBase64.startsWith('data:')
        ? `data:image/png;base64,${rawBase64}`
        : rawBase64;

    return {
      instanceName,
      base64,
      code: data?.code || data?.qrcode?.code || null,
      pairingCode: data?.pairingCode || null,
      count: typeof data?.count === 'number' ? data.count : undefined,
      status: 'connecting',
    };
  }

  async createInstance(instanceName: string, number?: string): Promise<QrCodePayload> {
    const payload: Record<string, unknown> = {
      instanceName,
      integration: 'WHATSAPP-BAILEYS',
      qrcode: true,
    };
    if (number) {
      payload.number = number.replace(/\D/g, '');
    }

    const data = await this.request<any>('POST', '/instance/create', payload);
    const rawBase64 = data?.qrcode?.base64 || data?.base64 || null;
    const base64 =
      rawBase64 && !rawBase64.startsWith('data:')
        ? `data:image/png;base64,${rawBase64}`
        : rawBase64;

    return {
      instanceName,
      base64,
      code: data?.qrcode?.code || data?.code || null,
      pairingCode: data?.qrcode?.pairingCode || null,
      status: 'connecting',
    };
  }

  async logoutInstance(instanceName: string): Promise<void> {
    await this.request('DELETE', `/instance/logout/${encodeURIComponent(instanceName)}`);
  }

  async restartInstance(instanceName: string): Promise<void> {
    await this.request('PUT', `/instance/restart/${encodeURIComponent(instanceName)}`);
  }

  async findChats(instanceName: string): Promise<ChatSummary[]> {
    const data = await this.request<any>(
      'POST',
      `/chat/findChats/${encodeURIComponent(instanceName)}`,
      {}
    );

    const list: any[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.chats)
        ? data.chats
        : [];

    const normalized: ChatSummary[] = [];

    for (const c of list) {
      const remoteJid = String(c.remoteJid || c.id || '');
      if (!remoteJid || remoteJid === 'status@broadcast' || remoteJid.endsWith('@newsletter')) {
        continue;
      }

      const isGroup = remoteJid.endsWith('@g.us');
      const phoneRaw = jidToPhone(remoteJid);
      const phoneNumber = isGroup ? '' : formatPhoneDisplay(phoneRaw);
      const lastMsg = c.lastMessage || null;
      const extracted = lastMsg
        ? extractMessageContent(lastMsg.message || lastMsg)
        : { text: '', type: 'text' as MessageType };

      const lastTs = normalizeTimestamp(
        lastMsg?.messageTimestamp || c.updatedAt || c.conversationTimestamp || 0
      );

      const displayName =
        c.name ||
        c.pushName ||
        (lastMsg && !lastMsg.key?.fromMe ? lastMsg.pushName : null) ||
        phoneNumber ||
        remoteJid;

      let previewText = extracted.text;
      if (!previewText) {
        if (extracted.type === 'image') previewText = '📷 Imagen';
        else if (extracted.type === 'audio') previewText = '🎤 Audio';
        else if (extracted.type === 'video') previewText = '🎥 Video';
        else if (extracted.type === 'document') previewText = '📄 Documento';
        else if (extracted.type === 'sticker') previewText = '✨ Sticker';
      }

      normalized.push({
        instanceName,
        remoteJid,
        name: String(displayName),
        phoneNumber,
        profilePicUrl: c.profilePicUrl || c.profilePictureUrl || null,
        isGroup,
        unreadCount: Number(c.unreadCount || 0),
        lastMessageText: previewText,
        lastMessageFromMe: Boolean(lastMsg?.key?.fromMe ?? false),
        lastMessageTimestamp: lastTs,
        lastMessageType: extracted.type,
      });
    }

    normalized.sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp);
    return normalized;
  }

  async findMessages(
    instanceName: string,
    remoteJid: string,
    limit = 60
  ): Promise<ChatMessage[]> {
    const data = await this.request<any>(
      'POST',
      `/chat/findMessages/${encodeURIComponent(instanceName)}`,
      {
        where: {
          key: {
            remoteJid,
          },
        },
        page: 1,
        offset: limit,
      }
    );

    const records: any[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.messages?.records)
        ? data.messages.records
        : Array.isArray(data?.records)
          ? data.records
          : [];

    const messages = records.map((r) => normalizeMessageRecord(instanceName, r));
    messages.sort((a, b) => a.timestamp - b.timestamp);
    return messages;
  }

  async getMediaBase64(
    instanceName: string,
    messageId: string
  ): Promise<{ base64: string; mimetype: string } | null> {
    try {
      const data = await this.request<any>(
        'POST',
        `/chat/getBase64FromMediaMessage/${encodeURIComponent(instanceName)}`,
        {
          message: {
            key: { id: messageId },
          },
          convertToMp4: false,
        }
      );
      if (!data?.base64) return null;
      return {
        base64: data.base64,
        mimetype: data.mimetype || 'application/octet-stream',
      };
    } catch {
      return null;
    }
  }

  async markAsRead(
    instanceName: string,
    remoteJid: string,
    messageId?: string
  ): Promise<void> {
    try {
      await this.request(
        'POST',
        `/chat/markMessageAsRead/${encodeURIComponent(instanceName)}`,
        {
          readMessages: [
            {
              remoteJid,
              fromMe: false,
              ...(messageId ? { id: messageId } : {}),
            },
          ],
        }
      );
    } catch {
      // Non-critical if Evolution version handles markAsRead differently
    }
  }

  async sendText(input: SendTextInput): Promise<ChatMessage> {
    const number = input.remoteJid.includes('@g.us')
      ? input.remoteJid
      : jidToPhone(input.remoteJid);

    const data = await this.request<any>(
      'POST',
      `/message/sendText/${encodeURIComponent(input.instanceName)}`,
      {
        number,
        text: input.text,
      }
    );

    if (data?.key) {
      return normalizeMessageRecord(input.instanceName, data);
    }

    return {
      id: data?.id || `out-${Date.now()}`,
      instanceName: input.instanceName,
      remoteJid: input.remoteJid,
      fromMe: true,
      pushName: null,
      text: input.text,
      type: 'text',
      timestamp: Date.now(),
      status: 'SERVER_ACK',
      hasMedia: false,
    };
  }

  async sendMedia(input: SendMediaInput): Promise<ChatMessage> {
    const number = input.remoteJid.includes('@g.us')
      ? input.remoteJid
      : jidToPhone(input.remoteJid);

    const data = await this.request<any>(
      'POST',
      `/message/sendMedia/${encodeURIComponent(input.instanceName)}`,
      {
        number,
        mediatype: input.mediatype,
        mimetype: input.mimetype,
        caption: input.caption || '',
        media: input.media,
        fileName: input.fileName || 'archivo',
      }
    );

    if (data?.key) {
      return normalizeMessageRecord(input.instanceName, data);
    }

    return {
      id: data?.id || `out-media-${Date.now()}`,
      instanceName: input.instanceName,
      remoteJid: input.remoteJid,
      fromMe: true,
      pushName: null,
      text: input.caption || '',
      type: input.mediatype,
      timestamp: Date.now(),
      status: 'SERVER_ACK',
      mediaMimetype: input.mimetype,
      mediaFileName: input.fileName || null,
      hasMedia: true,
    };
  }

  async sendAudio(input: SendAudioInput): Promise<ChatMessage> {
    const number = input.remoteJid.includes('@g.us')
      ? input.remoteJid
      : jidToPhone(input.remoteJid);

    const data = await this.request<any>(
      'POST',
      `/message/sendWhatsAppAudio/${encodeURIComponent(input.instanceName)}`,
      {
        number,
        audio: input.audio,
      }
    );

    if (data?.key) {
      return normalizeMessageRecord(input.instanceName, data);
    }

    return {
      id: data?.id || `out-audio-${Date.now()}`,
      instanceName: input.instanceName,
      remoteJid: input.remoteJid,
      fromMe: true,
      pushName: null,
      text: '',
      type: 'audio',
      timestamp: Date.now(),
      status: 'SERVER_ACK',
      mediaMimetype: 'audio/ogg',
      hasMedia: true,
    };
  }

  async findContacts(instanceName: string): Promise<
    Array<{
      remoteJid: string;
      lid: string | null;
      name: string | null;
      pushName: string | null;
    }>
  > {
    try {
      const data = await this.request<any>(
        'POST',
        `/chat/findContacts/${encodeURIComponent(instanceName)}`,
        {}
      );
      const list: any[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.contacts)
          ? data.contacts
          : [];
      return list
        .map((c) => ({
          remoteJid: String(c.remoteJid || c.id || ''),
          lid: c.lid ? String(c.lid) : null,
          name: c.name ? String(c.name) : null,
          pushName: c.pushName ? String(c.pushName) : null,
        }))
        .filter((c) => Boolean(c.remoteJid));
    } catch {
      return [];
    }
  }

  async findGroupParticipants(
    instanceName: string,
    groupJid: string
  ): Promise<
    Array<{
      id: string;
      jid: string | null;
      lid: string | null;
      phoneNumber: string | null;
      name: string | null;
      pushName: string | null;
    }>
  > {
    try {
      const data = await this.request<any>(
        'GET',
        `/group/participants/${encodeURIComponent(instanceName)}?groupJid=${encodeURIComponent(groupJid)}`
      );
      const list: any[] = Array.isArray(data?.participants)
        ? data.participants
        : Array.isArray(data)
          ? data
          : [];
      return list.map((p) => ({
        id: String(p.id || ''),
        jid: p.jid ? String(p.jid) : null,
        lid: p.lid ? String(p.lid) : null,
        phoneNumber: p.phoneNumber ? String(p.phoneNumber) : null,
        name: p.name ? String(p.name) : null,
        pushName: p.pushName ? String(p.pushName) : null,
      }));
    } catch {
      try {
        const info = await this.request<any>(
          'GET',
          `/group/findGroupInfos/${encodeURIComponent(instanceName)}?groupJid=${encodeURIComponent(groupJid)}`
        );
        const list: any[] = Array.isArray(info?.participants)
          ? info.participants
          : [];
        return list.map((p) => ({
          id: String(p.id || ''),
          jid: p.jid ? String(p.jid) : null,
          lid: p.lid ? String(p.lid) : null,
          phoneNumber: p.phoneNumber ? String(p.phoneNumber) : null,
          name: p.name ? String(p.name) : null,
          pushName: p.pushName ? String(p.pushName) : null,
        }));
      } catch {
        return [];
      }
    }
  }

  async configureWebhook(instanceName: string, webhookUrl: string): Promise<void> {
    await this.request(
      'POST',
      `/webhook/set/${encodeURIComponent(instanceName)}`,
      {
        webhook: {
          enabled: true,
          url: webhookUrl,
          webhookByEvents: false,
          webhookBase64: false,
          events: [
            'MESSAGES_UPSERT',
            'MESSAGES_UPDATE',
            'CONNECTION_UPDATE',
            'QRCODE_UPDATED',
            'CHATS_UPSERT',
            'CHATS_UPDATE',
          ],
        },
      }
    );
  }
}
