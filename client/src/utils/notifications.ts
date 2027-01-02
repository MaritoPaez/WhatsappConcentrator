const STORAGE_KEY = 'wac_browser_notifications';

export interface NotificationPrefs {
  enabled: boolean;
  onMessage: boolean;
  onDisconnect: boolean;
}

export function getNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { enabled: false, onMessage: true, onDisconnect: true };
    }
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      onMessage: parsed.onMessage !== false,
      onDisconnect: parsed.onDisconnect !== false,
    };
  } catch {
    return { enabled: false, onMessage: true, onDisconnect: true };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

export async function showBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return;
  }

  const options: NotificationOptions = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fallback to window Notification below
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignore on platforms restricting constructor Notification
  }
}
