import type {
  ChatMessage,
  ChatSummary,
  InstanceSummary,
  QrCodePayload,
  SendAudioInput,
  SendMediaInput,
  SendTextInput,
} from '../types.js';

function createDemoQrSvg(label: string): string {
  // Deterministic visual QR-like SVG for demo mode
  const size = 21;
  const cell = 10;
  const pad = 16;
  const total = size * cell + pad * 2;
  let rects = '';
  let seed = 0;
  for (let i = 0; i < label.length; i++) {
    seed = (seed * 31 + label.charCodeAt(i)) >>> 0;
  }

  const isFinder = (r: number, c: number): boolean => {
    const inBox = (br: number, bc: number) =>
      r >= br && r < br + 7 && c >= bc && c < bc + 7;
    return inBox(0, 0) || inBox(0, size - 7) || inBox(size - 7, 0);
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinder(r, c)) {
        const lr = r < 7 ? r : r - (size - 7);
        const lc = c < 7 ? c : c - (size - 7);
        const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
        const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
        if (border || center) {
          rects += `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#111b21"/>`;
        }
      } else {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        if ((seed >>> 24) % 2 === 0) {
          rects += `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#111b21"/>`;
        }
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${total}" viewBox="0 0 ${total} ${total}"><rect width="100%" height="100%" fill="#ffffff" rx="12"/>${rects}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export class MockEvolutionProvider {
  private instances: Map<string, InstanceSummary> = new Map();
  private chats: Map<string, ChatSummary[]> = new Map();
  private messages: Map<string, ChatMessage[]> = new Map();
  private mediaStore: Map<string, { base64: string; mimetype: string }> = new Map();

  constructor() {
    this.seed();
  }

  private chatKey(instanceName: string, remoteJid: string): string {
    return `${instanceName}::${remoteJid}`;
  }

  private seed(): void {
    const now = Date.now();
    const min = 60_000;

    const initialInstances: InstanceSummary[] = [
      {
        id: 'inst-turnos',
        name: 'Turnos-Clinica',
        status: 'open',
        phoneNumber: '+54 9 11 4321-8890',
        ownerJid: '5491143218890@s.whatsapp.net',
        profileName: 'Turnos Clínica Central',
        profilePicUrl: null,
        unreadCount: 2,
        chatsCount: 3,
        messagesCount: 148,
        lastActivityAt: now - 3 * min,
        integration: 'WHATSAPP-BAILEYS',
      },
      {
        id: 'inst-tickets',
        name: 'Tickets-Soporte',
        status: 'open',
        phoneNumber: '+54 9 11 5890-1122',
        ownerJid: '5491158901122@s.whatsapp.net',
        profileName: 'Mesa de Tickets',
        profilePicUrl: null,
        unreadCount: 1,
        chatsCount: 2,
        messagesCount: 312,
        lastActivityAt: now - 11 * min,
        integration: 'WHATSAPP-BAILEYS',
      },
      {
        id: 'inst-envios',
        name: 'Envios-Pedidos',
        status: 'open',
        phoneNumber: '+54 9 351 610-4455',
        ownerJid: '5493516104455@s.whatsapp.net',
        profileName: 'Notificaciones Envíos',
        profilePicUrl: null,
        unreadCount: 0,
        chatsCount: 2,
        messagesCount: 94,
        lastActivityAt: now - 28 * min,
        integration: 'WHATSAPP-BAILEYS',
      },
      {
        id: 'inst-cobranzas',
        name: 'Cobranzas-Bot',
        status: 'close',
        phoneNumber: '+54 9 11 6772-9001',
        ownerJid: '5491167729001@s.whatsapp.net',
        profileName: 'Facturación y Avisos',
        profilePicUrl: null,
        unreadCount: 0,
        chatsCount: 1,
        messagesCount: 41,
        lastActivityAt: now - 185 * min,
        integration: 'WHATSAPP-BAILEYS',
      },
    ];

    for (const inst of initialInstances) {
      this.instances.set(inst.name, inst);
    }

    // Chats & Messages for Turnos-Clinica
    this.addSeedConversation(
      'Turnos-Clinica',
      '5491133445566@s.whatsapp.net',
      'Lucía Fernández',
      '+54 9 11 3344-5566',
      2,
      [
        {
          fromMe: true,
          text: '🏥 Recordatorio de turno: Hola Lucía, te recordamos tu consulta de Odontología mañana a las 10:30 hs con la Dra. Gómez. Respondé CONFIRMAR o REPROGRAMAR.',
          timestamp: now - 22 * min,
          status: 'READ',
        },
        {
          fromMe: false,
          pushName: 'Lucía Fernández',
          text: 'Hola! Justo se me complicó en el trabajo 😅',
          timestamp: now - 4 * min,
          status: 'DELIVERY_ACK',
        },
        {
          fromMe: false,
          pushName: 'Lucía Fernández',
          text: '¿Tendrán lugar a la tarde después de las 17 hs?',
          timestamp: now - 3 * min,
          status: 'DELIVERY_ACK',
        },
      ]
    );

    this.addSeedConversation(
      'Turnos-Clinica',
      '5491144556677@s.whatsapp.net',
      'Martín Sosa',
      '+54 9 11 4455-6677',
      0,
      [
        {
          fromMe: true,
          text: '🏥 Recordatorio de turno: Hola Martín, tu turno de Kinesiología es hoy a las 16:00 hs.',
          timestamp: now - 65 * min,
          status: 'READ',
        },
        {
          fromMe: false,
          pushName: 'Martín Sosa',
          text: 'CONFIRMAR. Gracias!',
          timestamp: now - 58 * min,
          status: 'READ',
        },
        {
          fromMe: true,
          text: '✅ ¡Perfecto! Tu turno quedó confirmado. Te esperamos.',
          timestamp: now - 57 * min,
          status: 'READ',
        },
      ]
    );

    this.addSeedConversation(
      'Turnos-Clinica',
      '5491122339988@s.whatsapp.net',
      'Carla Benítez',
      '+54 9 11 2233-9988',
      0,
      [
        {
          fromMe: true,
          text: '🏥 Recordatorio de turno: Hola Carla, te recordamos tu estudio de laboratorio el lunes a las 08:00 hs (recordá asistir con 8 hs de ayuno).',
          timestamp: now - 140 * min,
          status: 'DELIVERY_ACK',
        },
      ]
    );

    // Chats & Messages for Tickets-Soporte
    this.addSeedConversation(
      'Tickets-Soporte',
      '5491166778899@s.whatsapp.net',
      'Ferretería El Sol (Diego)',
      '+54 9 11 6677-8899',
      1,
      [
        {
          fromMe: true,
          text: '🎫 Ticket #4821 creado correctamente.\nAsunto: Error al imprimir factura electrónica.\nEstado: En revisión técnica.',
          timestamp: now - 45 * min,
          status: 'READ',
        },
        {
          fromMe: false,
          pushName: 'Diego',
          text: 'Hola! Les aviso que reiniciamos la impresora fiscal y sigue tirando código E-42, ¿lo pueden ver urgente?',
          timestamp: now - 11 * min,
          status: 'DELIVERY_ACK',
        },
      ]
    );

    this.addSeedConversation(
      'Tickets-Soporte',
      '5491177889900@s.whatsapp.net',
      'Estudio Contable R&M',
      '+54 9 11 7788-9900',
      0,
      [
        {
          fromMe: true,
          text: '🎫 Ticket #4819 resuelto.\nDetalle: Se actualizó el certificado digital AFIP.',
          timestamp: now - 110 * min,
          status: 'READ',
        },
      ]
    );

    // Chats & Messages for Envios-Pedidos
    this.addSeedConversation(
      'Envios-Pedidos',
      '5493514445566@s.whatsapp.net',
      'Sofía Pereyra',
      '+54 9 351 444-5566',
      0,
      [
        {
          fromMe: true,
          text: '📦 ¡Tu pedido #9034 ya está en camino! El repartidor llegará hoy entre las 14 y 17 hs.',
          timestamp: now - 28 * min,
          status: 'READ',
        },
      ]
    );

    this.addSeedConversation(
      'Envios-Pedidos',
      '5493518889900@s.whatsapp.net',
      'Nicolás Herrera',
      '+54 9 351 888-9900',
      0,
      [
        {
          fromMe: true,
          text: '📦 Pedido #9031 entregado en portería. ¡Gracias por tu compra!',
          timestamp: now - 95 * min,
          status: 'READ',
        },
      ]
    );

    // Chats & Messages for Cobranzas-Bot (offline)
    this.addSeedConversation(
      'Cobranzas-Bot',
      '5491199001122@s.whatsapp.net',
      'Distribuidora Norte',
      '+54 9 11 9900-1122',
      0,
      [
        {
          fromMe: true,
          text: '🧾 Te enviamos el comprobante de tu factura FC-0004-00018291 con vencimiento el 10/01.',
          timestamp: now - 185 * min,
          status: 'DELIVERY_ACK',
        },
      ]
    );
  }

  private addSeedConversation(
    instanceName: string,
    remoteJid: string,
    name: string,
    phoneNumber: string,
    unreadCount: number,
    msgs: Array<{
      fromMe: boolean;
      pushName?: string;
      text: string;
      timestamp: number;
      status: ChatMessage['status'];
    }>
  ): void {
    const formattedMsgs: ChatMessage[] = msgs.map((m, idx) => ({
      id: `demo-${instanceName}-${remoteJid}-${idx}`,
      instanceName,
      remoteJid,
      fromMe: m.fromMe,
      pushName: m.pushName || null,
      text: m.text,
      type: 'text',
      timestamp: m.timestamp,
      status: m.status,
      hasMedia: false,
    }));

    this.messages.set(this.chatKey(instanceName, remoteJid), formattedMsgs);
    const last = formattedMsgs[formattedMsgs.length - 1];

    const list = this.chats.get(instanceName) || [];
    list.push({
      instanceName,
      remoteJid,
      name,
      phoneNumber,
      profilePicUrl: null,
      isGroup: false,
      unreadCount,
      lastMessageText: last?.text || '',
      lastMessageFromMe: Boolean(last?.fromMe),
      lastMessageTimestamp: last?.timestamp || Date.now(),
      lastMessageType: last?.type || 'text',
    });
    list.sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp);
    this.chats.set(instanceName, list);
  }

  async fetchInstances(): Promise<InstanceSummary[]> {
    return Array.from(this.instances.values()).map((inst) => {
      const chatList = this.chats.get(inst.name) || [];
      const unread = chatList.reduce((acc, c) => acc + c.unreadCount, 0);
      return {
        ...inst,
        unreadCount: unread,
        chatsCount: chatList.length,
      };
    });
  }

  async connectInstance(instanceName: string): Promise<QrCodePayload> {
    const inst = this.instances.get(instanceName);
    if (inst && inst.status === 'open') {
      return {
        instanceName,
        base64: null,
        code: null,
        pairingCode: null,
        status: 'open',
      };
    }

    if (inst) {
      inst.status = 'connecting';
    }

    return {
      instanceName,
      base64: createDemoQrSvg(`${instanceName}-${Date.now()}`),
      code: `DEMO-QR-${instanceName}`,
      pairingCode: 'W8K2-9P4M',
      count: 1,
      status: 'connecting',
    };
  }

  simulateConnectComplete(instanceName: string): InstanceSummary | null {
    const inst = this.instances.get(instanceName);
    if (!inst) return null;
    inst.status = 'open';
    inst.lastActivityAt = Date.now();
    return { ...inst };
  }

  async createInstance(instanceName: string, number?: string): Promise<QrCodePayload> {
    const cleanPhone = number ? `+${number.replace(/\D/g, '')}` : '+54 9 11 0000-0000';
    this.instances.set(instanceName, {
      id: `demo-${instanceName}`,
      name: instanceName,
      status: 'connecting',
      phoneNumber: cleanPhone,
      ownerJid: null,
      profileName: instanceName,
      profilePicUrl: null,
      unreadCount: 0,
      chatsCount: 0,
      messagesCount: 0,
      lastActivityAt: Date.now(),
      integration: 'WHATSAPP-BAILEYS',
    });
    this.chats.set(instanceName, []);
    return this.connectInstance(instanceName);
  }

  async logoutInstance(instanceName: string): Promise<void> {
    const inst = this.instances.get(instanceName);
    if (inst) {
      inst.status = 'close';
    }
  }

  async restartInstance(instanceName: string): Promise<void> {
    const inst = this.instances.get(instanceName);
    if (inst) {
      inst.status = 'open';
      inst.lastActivityAt = Date.now();
    }
  }

  async findChats(instanceName: string): Promise<ChatSummary[]> {
    const list = this.chats.get(instanceName) || [];
    return [...list].sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp);
  }

  async findMessages(instanceName: string, remoteJid: string): Promise<ChatMessage[]> {
    return [...(this.messages.get(this.chatKey(instanceName, remoteJid)) || [])];
  }

  async getMediaBase64(_instanceName: string, messageId: string) {
    return this.mediaStore.get(messageId) || null;
  }

  async markAsRead(instanceName: string, remoteJid: string): Promise<void> {
    const list = this.chats.get(instanceName) || [];
    const chat = list.find((c) => c.remoteJid === remoteJid);
    if (chat) {
      chat.unreadCount = 0;
    }
  }

  async sendText(input: SendTextInput): Promise<ChatMessage> {
    const msg: ChatMessage = {
      id: `demo-out-${Date.now()}`,
      instanceName: input.instanceName,
      remoteJid: input.remoteJid,
      fromMe: true,
      pushName: null,
      text: input.text,
      type: 'text',
      timestamp: Date.now(),
      status: 'DELIVERY_ACK',
      hasMedia: false,
    };
    this.appendMessage(msg, input.text);
    return msg;
  }

  async sendMedia(input: SendMediaInput): Promise<ChatMessage> {
    const id = `demo-media-${Date.now()}`;
    this.mediaStore.set(id, { base64: input.media, mimetype: input.mimetype });

    const msg: ChatMessage = {
      id,
      instanceName: input.instanceName,
      remoteJid: input.remoteJid,
      fromMe: true,
      pushName: null,
      text: input.caption || '',
      type: input.mediatype,
      timestamp: Date.now(),
      status: 'DELIVERY_ACK',
      mediaMimetype: input.mimetype,
      mediaFileName: input.fileName || null,
      hasMedia: true,
    };
    const preview =
      input.caption ||
      (input.mediatype === 'image'
        ? '📷 Imagen'
        : input.mediatype === 'video'
          ? '🎥 Video'
          : `📄 ${input.fileName || 'Documento'}`);
    this.appendMessage(msg, preview);
    return msg;
  }

  async sendAudio(input: SendAudioInput): Promise<ChatMessage> {
    const id = `demo-audio-${Date.now()}`;
    this.mediaStore.set(id, { base64: input.audio, mimetype: 'audio/webm' });

    const msg: ChatMessage = {
      id,
      instanceName: input.instanceName,
      remoteJid: input.remoteJid,
      fromMe: true,
      pushName: null,
      text: '',
      type: 'audio',
      timestamp: Date.now(),
      status: 'DELIVERY_ACK',
      mediaMimetype: 'audio/webm',
      hasMedia: true,
    };
    this.appendMessage(msg, '🎤 Audio');
    return msg;
  }

  private appendMessage(msg: ChatMessage, preview: string): void {
    const key = this.chatKey(msg.instanceName, msg.remoteJid);
    const list = this.messages.get(key) || [];
    list.push(msg);
    this.messages.set(key, list);

    const instChats = this.chats.get(msg.instanceName) || [];
    const existing = instChats.find((c) => c.remoteJid === msg.remoteJid);
    if (existing) {
      existing.lastMessageText = preview;
      existing.lastMessageFromMe = msg.fromMe;
      existing.lastMessageTimestamp = msg.timestamp;
      existing.lastMessageType = msg.type;
      if (msg.fromMe) existing.unreadCount = 0;
    }

    const inst = this.instances.get(msg.instanceName);
    if (inst) {
      inst.lastActivityAt = msg.timestamp;
      inst.messagesCount += 1;
    }
  }
}
