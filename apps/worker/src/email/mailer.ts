import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import type { EmailJobData } from "@finwish/shared-types";
import { env } from "../config/env";
import { sendWithBrevo } from "./brevo";
import { LOGO_CID, renderEmail } from "./templates";

const LOGO_PATH = fileURLToPath(new URL("./assets/logo-isotipo.png", import.meta.url));

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
});

/** "mauricio@gmail.com" -> "m***@gmail.com": en los logs nunca va la dirección completa ni el código. */
export function maskEmail(address: string): string {
  const [local = "", domain = ""] = address.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

export async function sendEmail(data: EmailJobData): Promise<void> {
  if (env.BREVO_API_KEY) {
    // Su API no admite imágenes incrustadas: el logo se toma de la web
    const { subject, html, text } = renderEmail(data, { webUrl: env.WEB_URL, logoSrc: `${env.WEB_URL.replace(/\/$/, "")}/icons/icon-192.png` });
    await sendWithBrevo({ from: env.MAIL_FROM, to: data.to, subject, html, text }, env.BREVO_API_KEY);
    console.log(`[email] ${data.type} enviado a ${maskEmail(data.to)}`);
    return;
  }

  const hasLogo = existsSync(LOGO_PATH);
  const { subject, html, text } = renderEmail(data, {
    webUrl: env.WEB_URL,
    logoSrc: hasLogo ? `cid:${LOGO_CID}` : undefined,
  });

  await transport.sendMail({
    from: env.MAIL_FROM,
    to: data.to,
    subject,
    text,
    html,
    // El logo va adjunto e incrustado (cid): se ve aunque el cliente bloquee imágenes remotas.
    attachments: hasLogo ? [{ filename: "finwish.png", path: LOGO_PATH, cid: LOGO_CID }] : [],
  });
  console.log(`[email] ${data.type} enviado a ${maskEmail(data.to)}`);
}
