export async function notifyTelegram(params: {
  title: string;
  clipId?: string;
  youtubeUrl?: string;
  statusLabel?: string;
}): Promise<boolean> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return false;

  const lines = [
    `🎬 *ClipForge Content Agent* — ${params.statusLabel || 'Published'}`,
    `*Title:* ${params.title}`,
    params.clipId ? `*Clip:* \`${params.clipId}\`` : '',
    params.youtubeUrl ? `*Watch:* ${params.youtubeUrl}` : '',
  ].filter(Boolean);

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join('\n'),
        parse_mode: 'Markdown',
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
