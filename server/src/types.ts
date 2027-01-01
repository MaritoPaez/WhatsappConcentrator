export type InstanceStatus = 'open' | 'connecting' | 'close';

export interface InstanceSummary {
  id: string;
  name: string;
  status: InstanceStatus;
  phoneNumber: string | null;
  ownerJid: string | null;
  profileName: string | null;
  profilePicUrl: string | null;
  unreadCount: number;
  chatsCount: number;
  messagesCount: number;
  lastActivityAt: number | null;
  integration: string;
}

export interface ChatSummary {
  instanceName: string;
  remoteJid: string;
  name: string;
  phoneNumber: string;
  profilePicUrl: string | null;
  isGroup: boolean;
  unreadCount: number;
  lastMessageText: string;
  lastMessageFromMe: boolean;
  lastMessageTimestamp: number;
  lastMessageType: MessageType;
}

export type MessageType =
  | 'text'
  | 'image'
  | 'audio'
  | 'video'
  | 'document'
  | 'sticker'
  | 'unknown';

export interface ChatMessage {
  id: string;
  instanceName: string;
  remoteJid: string;
  fromMe: boolean;
  pushName: string | null;
  participant?: string | null;
  participantAlt?: string | null;
  text: string;
  type: MessageType;
  timestamp: number;
  status: 'PENDING' | 'SERVER_ACK' | 'DELIVERY_ACK' | 'READ' | 'ERROR';
  mediaUrl?: string | null;
  mediaMimetype?: string | null;
  mediaFileName?: string | null;
  hasMedia: boolean;
  rawKey?: {
    id: string;
    remoteJid: string;
    fromMe: boolean;
    participant?: string;
  };
}

export interface QrCodePayload {
  instanceName: string;
  base64: string | null;
  code: string | null;
  pairingCode: string | null;
  count?: number;
  status?: InstanceStatus;
}

export interface SendTextInput {
  instanceName: string;
  remoteJid: string;
  text: string;
}

export interface SendMediaInput {
  instanceName: string;
  remoteJid: string;
  mediatype: 'image' | 'video' | 'document';
  mimetype: string;
  media: string; // base64 without data: prefix or URL
  caption?: string;
  fileName?: string;
}

export interface SendAudioInput {
  instanceName: string;
  remoteJid: string;
  audio: string; // base64 without data: prefix
}

export interface HealthStats {
  totalInstances: number;
  onlineCount: number;
  connectingCount: number;
  offlineCount: number;
  totalUnread: number;
  demoMode: boolean;
  evolutionApiUrl: string | null;
  lastSyncedAt: number;
}
