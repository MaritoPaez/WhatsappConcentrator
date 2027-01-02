import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface RuntimeSettings {
  evolutionApiUrl: string;
  evolutionApiKey: string;
  demoMode: boolean;
  pollIntervalMs: number;
  webhookSecret: string;
  authUsername: string;
  authPassword: string;
  hiddenInstances: string[];
  instanceOrder: string[];
  telegramBotToken: string;
  telegramChatId: string;
  alertOnDisconnect: boolean;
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

const DEFAULT_DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../../data');

const SETTINGS_FILE = path.join(DEFAULT_DATA_DIR, 'settings.json');

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

class SettingsStore {
  private current: RuntimeSettings;

  constructor() {
    this.current = this.load();
  }

  private getDefaults(): RuntimeSettings {
    return {
      evolutionApiUrl: config.evolutionApiUrl,
      evolutionApiKey: config.evolutionApiKey,
      demoMode: config.demoMode,
      pollIntervalMs: config.pollIntervalMs,
      webhookSecret: config.webhookSecret,
      authUsername: config.authUsername,
      authPassword: config.authPassword,
      hiddenInstances: [],
      instanceOrder: [],
      telegramBotToken: '',
      telegramChatId: '',
      alertOnDisconnect: true,
    };
  }

  private load(): RuntimeSettings {
    const defaults = this.getDefaults();
    try {
      if (!fs.existsSync(SETTINGS_FILE)) {
        return defaults;
      }
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      const saved = JSON.parse(raw) as Partial<RuntimeSettings>;
      const merged: RuntimeSettings = {
        evolutionApiUrl:
          typeof saved.evolutionApiUrl === 'string'
            ? stripTrailingSlash(saved.evolutionApiUrl.trim())
            : defaults.evolutionApiUrl,
        evolutionApiKey:
          typeof saved.evolutionApiKey === 'string'
            ? saved.evolutionApiKey.trim()
            : defaults.evolutionApiKey,
        demoMode:
          typeof saved.demoMode === 'boolean'
            ? saved.demoMode
            : defaults.demoMode,
        pollIntervalMs:
          typeof saved.pollIntervalMs === 'number' && saved.pollIntervalMs >= 4000
            ? saved.pollIntervalMs
            : defaults.pollIntervalMs,
        webhookSecret:
          typeof saved.webhookSecret === 'string'
            ? saved.webhookSecret.trim()
            : defaults.webhookSecret,
        authUsername:
          typeof saved.authUsername === 'string' && saved.authUsername.trim()
            ? saved.authUsername.trim()
            : defaults.authUsername,
        authPassword:
          typeof saved.authPassword === 'string' && saved.authPassword
            ? saved.authPassword
            : defaults.authPassword,
        hiddenInstances: Array.isArray(saved.hiddenInstances)
          ? saved.hiddenInstances.filter((x): x is string => typeof x === 'string')
          : [],
        instanceOrder: Array.isArray(saved.instanceOrder)
          ? saved.instanceOrder.filter((x): x is string => typeof x === 'string')
          : [],
        telegramBotToken:
          typeof saved.telegramBotToken === 'string'
            ? saved.telegramBotToken.trim()
            : '',
        telegramChatId:
          typeof saved.telegramChatId === 'string'
            ? saved.telegramChatId.trim()
            : '',
        alertOnDisconnect:
          typeof saved.alertOnDisconnect === 'boolean'
            ? saved.alertOnDisconnect
            : true,
      };
      if (!merged.evolutionApiUrl) {
        merged.demoMode = true;
      }
      return merged;
    } catch (err) {
      console.error('[SettingsStore] Error reading settings.json, using defaults:', err);
      return defaults;
    }
  }

  get(): RuntimeSettings {
    return {
      ...this.current,
      hiddenInstances: [...this.current.hiddenInstances],
      instanceOrder: [...this.current.instanceOrder],
    };
  }

  getPublic(): PublicSettings {
    return {
      evolutionApiUrl: this.current.evolutionApiUrl,
      hasEvolutionApiKey: Boolean(this.current.evolutionApiKey),
      demoMode: this.current.demoMode,
      pollIntervalMs: this.current.pollIntervalMs,
      webhookSecret: this.current.webhookSecret,
      authUsername: this.current.authUsername,
      usingDefaultPassword:
        this.current.authUsername === 'admin' &&
        this.current.authPassword === 'changeme123',
      hiddenInstances: [...this.current.hiddenInstances],
      instanceOrder: [...this.current.instanceOrder],
      hasTelegramBotToken: Boolean(this.current.telegramBotToken),
      telegramChatId: this.current.telegramChatId,
      alertOnDisconnect: this.current.alertOnDisconnect,
    };
  }

  update(patch: Partial<RuntimeSettings>): RuntimeSettings {
    const next: RuntimeSettings = {
      ...this.current,
      hiddenInstances: [...this.current.hiddenInstances],
      instanceOrder: [...this.current.instanceOrder],
    };

    if (typeof patch.evolutionApiUrl === 'string') {
      next.evolutionApiUrl = stripTrailingSlash(patch.evolutionApiUrl.trim());
    }
    if (typeof patch.evolutionApiKey === 'string') {
      next.evolutionApiKey = patch.evolutionApiKey.trim();
    }
    if (typeof patch.demoMode === 'boolean') {
      next.demoMode = patch.demoMode;
    }
    if (typeof patch.pollIntervalMs === 'number' && !Number.isNaN(patch.pollIntervalMs)) {
      next.pollIntervalMs = Math.max(4000, Math.min(300000, Math.round(patch.pollIntervalMs)));
    }
    if (typeof patch.webhookSecret === 'string') {
      next.webhookSecret = patch.webhookSecret.trim();
    }
    if (typeof patch.authUsername === 'string' && patch.authUsername.trim()) {
      next.authUsername = patch.authUsername.trim();
    }
    if (typeof patch.authPassword === 'string' && patch.authPassword.length > 0) {
      next.authPassword = patch.authPassword;
    }
    if (Array.isArray(patch.hiddenInstances)) {
      next.hiddenInstances = Array.from(
        new Set(
          patch.hiddenInstances
            .filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
            .map((x) => x.trim())
        )
      );
    }
    if (Array.isArray(patch.instanceOrder)) {
      next.instanceOrder = Array.from(
        new Set(
          patch.instanceOrder
            .filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
            .map((x) => x.trim())
        )
      );
    }
    if (typeof patch.telegramBotToken === 'string') {
      next.telegramBotToken = patch.telegramBotToken.trim();
    }
    if (typeof patch.telegramChatId === 'string') {
      next.telegramChatId = patch.telegramChatId.trim();
    }
    if (typeof patch.alertOnDisconnect === 'boolean') {
      next.alertOnDisconnect = patch.alertOnDisconnect;
    }

    // If no Evolution API URL is set, force demo mode so the app remains usable
    if (!next.evolutionApiUrl) {
      next.demoMode = true;
    }

    this.current = next;
    this.persist();
    return this.get();
  }

  private persist(): void {
    fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
    fs.writeFileSync(
      SETTINGS_FILE,
      JSON.stringify(this.current, null, 2),
      { encoding: 'utf8', mode: 0o600 }
    );
  }
}

export const settingsStore = new SettingsStore();
