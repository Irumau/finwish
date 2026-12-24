/** "FinWish <hola@finwish.app>" → nombre y dirección por separado, como los pide Brevo. */
export function parseSender(from: string): { name?: string; email: string } {
  const match = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+)>\s*$/.exec(from);
  if (!match) return { email: from.trim() };
  return match[1] ? { name: match[1], email: match[2]! } : { email: match[2]! };
}

export type BrevoMessage = { from: string; to: string; subject: string; html: string; text: string };

/**
 * Manda un correo por la API de Brevo (HTTPS). Sirve donde el alojamiento bloquea los puertos de SMTP.
 * El error lleva solo el código de respuesta: nunca la dirección ni el contenido, que puede traer un código de acceso.
 */
export async function sendWithBrevo(message: BrevoMessage, apiKey: string, request: typeof fetch = fetch): Promise<void> {
  const response = await request("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: parseSender(message.from),
      to: [{ email: message.to }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { code?: unknown } | null;
    throw new Error(`Brevo respondió ${response.status}${typeof detail?.code === "string" ? ` (${detail.code})` : ""}`);
  }
}
