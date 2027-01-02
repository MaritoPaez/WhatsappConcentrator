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

export type MessageType =
  | 'text'
  | 'image'
  | 'audio'
  | 'video'
  | 'document'
  | 'sticker'
  | 'unknown';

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

export interface ChatMessage {
  id: string;
  instanceName: string;
  remoteJid: string;
  fromMe: boolean;
  pushName: string | null;
  text: string;
  type: MessageType;
  timestamp: number;
  status: 'PENDING' | 'SERVER_ACK' | 'DELIVERY_ACK' | 'READ' | 'ERROR';
  mediaUrl?: string | null;
  mediaMimetype?: string | null;
  mediaFileName?: string | null;
  hasMedia: boolean;
}

export interface QrCodePayload {
  instanceName: string;
  base64: string | null;
  code: string | null;
  pairingCode: string | null;
  count?: number;
  status?: InstanceStatus;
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

export interface AuthState {
  authenticated: boolean;
  username?: string;
  demoMode: boolean;
}

export interface PublicSettings {
  evolutionApiUrl: string;
  hasEvolutionApiKey: boolean;
  demoMode: boolean;
  pollIntervalMs: number;
  webhookSecret: string;
  authUsername: string;
  usingDefaultPassword: boolean;
  hiddenInstances: string[];
  instanceOrder: string[];
  hasTelegramBotToken: boolean;
  telegramChatId: string;
  alertOnDisconnect: boolean;
}

export interface TestConnectionResult {
  ok: boolean;
  instancesCount?: number;
  onlineCount?: number;
  instanceNames?: string[];
  error?: string;
}
