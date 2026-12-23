export interface TeamNotificationEvent {
  type: "intake" | "published" | "failed" | "token_expiring";
  title: string;
  message: string;
  url?: string;
}

export async function sendTeamNotification(
  event: TeamNotificationEvent
): Promise<{ sent: boolean; reason?: string }> {
  const webhookUrl = process.env.NOTIFY_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return { sent: false, reason: "NOTIFY_WEBHOOK_URL not configured" };
  }

  const isDiscord =
    webhookUrl.includes("discord.com/api/webhooks") ||
    webhookUrl.includes("discordapp.com/api/webhooks");

  const lines = isDiscord
    ? [`**[${event.title}]**`, event.message]
    : [`*[${event.title}]*`, event.message];

  if (event.url?.trim()) {
    lines.push(event.url.trim());
  }

  const payload = isDiscord
    ? { content: lines.join("\n") }
    : { text: lines.join("\n") };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { sent: false, reason: `Webhook responded with HTTP ${res.status}` };
    }

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Webhook delivery failed",
    };
  }
}
