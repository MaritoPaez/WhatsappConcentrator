export async function sendTelegramAlert(
  botToken: string,
  chatId: string,
  text: string
): Promise<void> {
  if (!botToken || !chatId) return;
  const url = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Telegram API error (${res.status}): ${errText.slice(0, 200)}`);
  }
}
