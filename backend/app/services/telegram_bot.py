import os
import json
import urllib.request
from typing import Optional


def send_telegram_approval(
    title: str,
    youtube_url: Optional[str] = None,
    clip_id: Optional[str] = None,
    status_label: str = "Scheduled / Uploaded",
) -> bool:
    """
    Send a Telegram summary/notification for newly rendered or published Shorts.
    Safely no-ops when TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured.
    """
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if not bot_token or not chat_id:
        return False

    lines = [
        f"🎬 *ClipForge Content Agent* — {status_label}",
        f"*Title:* {title}",
    ]
    if clip_id:
        lines.append(f"*Clip ID:* `{clip_id}`")
    if youtube_url:
        lines.append(f"*YouTube Short:* {youtube_url}")

    payload = {
        "chat_id": chat_id,
        "text": "\n".join(lines),
        "parse_mode": "Markdown",
    }
    if youtube_url:
        payload["reply_markup"] = {
            "inline_keyboard": [[{"text": "Watch Short", "url": youtube_url}]]
        }

    req = urllib.request.Request(
        f"https://api.telegram.org/bot{bot_token}/sendMessage",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status == 200
    except Exception:
        return False
