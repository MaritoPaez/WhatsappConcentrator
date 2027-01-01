import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../../data');

const READ_STATE_FILE = path.join(DEFAULT_DATA_DIR, 'readState.json');

interface ReadStateData {
  // key: "instanceName::remoteJid" -> timestamp (ms) up to which messages are read
  chats: Record<string, number>;
  // key: "instanceName" -> timestamp (ms) when "mark all as read" was clicked
  instances: Record<string, number>;
}

class ReadStateStore {
  private data: ReadStateData;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.data = this.load();
  }

  private load(): ReadStateData {
    try {
      if (!fs.existsSync(READ_STATE_FILE)) {
        return { chats: {}, instances: {} };
      }
      const raw = fs.readFileSync(READ_STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ReadStateData>;
      return {
        chats: parsed.chats && typeof parsed.chats === 'object' ? parsed.chats : {},
        instances:
          parsed.instances && typeof parsed.instances === 'object'
            ? parsed.instances
            : {},
      };
    } catch {
      return { chats: {}, instances: {} };
    }
  }

  private schedulePersist(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
        fs.writeFileSync(
          READ_STATE_FILE,
          JSON.stringify(this.data, null, 2),
          { encoding: 'utf8', mode: 0o600 }
        );
      } catch (err) {
        console.error('[ReadStateStore] Error persisting readState.json:', err);
      }
    }, 300);
  }

  private key(instanceName: string, remoteJid: string): string {
    return `${instanceName}::${remoteJid}`;
  }

  getReadWatermark(instanceName: string, remoteJid: string): number {
    const chatTs = this.data.chats[this.key(instanceName, remoteJid)] || 0;
    const instTs = this.data.instances[instanceName] || 0;
    return Math.max(chatTs, instTs);
  }

  markChatRead(instanceName: string, remoteJid: string, upToTs?: number): void {
    const k = this.key(instanceName, remoteJid);
    const ts = Math.max(Date.now(), upToTs || 0);
    if (ts > (this.data.chats[k] || 0)) {
      this.data.chats[k] = ts;
      this.schedulePersist();
    }
  }

  markInstanceAllRead(instanceName: string, upToTs?: number): void {
    const ts = Math.max(Date.now(), upToTs || 0);
    this.data.instances[instanceName] = ts;
    this.schedulePersist();
  }
}

export const readStateStore = new ReadStateStore();
