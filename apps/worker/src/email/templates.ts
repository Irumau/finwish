import { priceDropPercent, type EmailJobData } from "@finwish/shared-types";

/**
 * Correos con la identidad "Pop Noche": franja violeta con el logo, tarjeta con borde de tinta y
 * sombra dura, código grande en un recuadro y detalles en rosa. Solo tablas y estilos en línea:
 * los clientes de correo (Gmail, Outlook) no entienden CSS moderno ni fuentes web.
 */
const C = {
  band: "#5B2BD1",
  bandText: "#E4D8FF",
  pink: "#FF6FB5",
  pinkSoft: "#FFE3F1",
  ink: "#1B1033",
  inkSoft: "#5A4D78",
  page: "#FFF8FC",
  codeBg: "#F1EBFF",
  white: "#FFFFFF",
};
const HEAD_FONT = "'Bricolage Grotesque','Trebuchet MS','Arial Black',Arial,sans-serif";
const BODY_FONT = "'DM Sans','Segoe UI',Helvetica,Arial,sans-serif";
const CODE_FONT = "'SFMono-Regular',Consolas,'Courier New',monospace";

export const LOGO_CID = "finwish-logo";

export type RenderedEmail = { subject: string; html: string; text: string };
export type RenderOptions = {
  /** Dirección de la web, para el botón. */
  webUrl: string;
  /** `cid:finwish-logo` si el logo va adjunto; sin él se muestra solo el nombre escrito. */
  logoSrc?: string;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type Layout = {
  preheader: string;
  title: string;
  paragraphs: string[]; // texto ya escapado
  code?: string;
  codeNote?: string;
  footnote: string;
  button?: { label: string; href: string };
};

function layout(l: Layout, o: RenderOptions): string {
  const logo = o.logoSrc
    ? `<td style="padding:0 12px 0 0;vertical-align:middle;"><img src="${o.logoSrc}" width="44" height="44" alt="" style="display:block;border:0;outline:none;"></td>`
    : "";
  const paragraphs = l.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-family:${BODY_FONT};font-size:16px;line-height:24px;color:${C.ink};">${p}</p>`,
    )
    .join("");
  const code = l.code
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0 8px 0;"><tr><td align="center" style="background:${C.codeBg};border:2px solid ${C.ink};border-radius:18px;padding:18px 8px;">
        <div style="font-family:${CODE_FONT};font-size:38px;line-height:44px;font-weight:700;letter-spacing:10px;color:${C.ink};padding-left:10px;">${l.code}</div>
      </td></tr></table>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 22px auto;"><tr><td style="background:${C.pinkSoft};border:2px solid ${C.ink};border-radius:10px;padding:4px 12px;font-family:${BODY_FONT};font-size:13px;line-height:18px;font-weight:700;color:${C.ink};">${l.codeNote ?? ""}</td></tr></table>`
    : "";
  const button = l.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 4px 0;"><tr><td style="background:${C.pink};border:2px solid ${C.ink};border-radius:18px;"><a href="${escapeHtml(l.button.href)}" style="display:inline-block;padding:13px 24px;font-family:${BODY_FONT};font-size:16px;font-weight:700;color:${C.ink};text-decoration:none;">${escapeHtml(l.button.label)}</a></td></tr></table>`
    : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(l.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(l.preheader)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${C.page};">
<tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px;">
    <tr><td style="background:${C.white};border:2px solid ${C.ink};border-radius:26px;box-shadow:5px 5px 0 ${C.ink};overflow:hidden;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td style="background:${C.band};padding:22px 26px;border-bottom:2px solid ${C.ink};border-radius:24px 24px 0 0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            ${logo}
            <td style="vertical-align:middle;font-family:${HEAD_FONT};font-size:28px;line-height:32px;font-weight:800;letter-spacing:-0.5px;color:${C.white};">Fin<span style="color:${C.pink};">Wish</span></td>
          </tr></table>
          <div style="margin-top:10px;font-family:${BODY_FONT};font-size:14px;line-height:20px;color:${C.bandText};">Ahorrá para lo que de verdad querés.</div>
        </td></tr>
        <tr><td style="padding:28px 26px 26px 26px;">
          <h1 style="margin:0 0 16px 0;font-family:${HEAD_FONT};font-size:26px;line-height:32px;font-weight:800;color:${C.ink};">${escapeHtml(l.title)}</h1>
          ${paragraphs}
          ${code}
          ${button}
          <p style="margin:18px 0 0 0;font-family:${BODY_FONT};font-size:13px;line-height:20px;color:${C.inkSoft};">${l.footnote}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
  <div style="max-width:520px;padding:16px 8px 0 8px;font-family:${BODY_FONT};font-size:12px;line-height:18px;color:${C.inkSoft};text-align:center;">FinWish es una herramienta de registro personal: no mueve dinero real.<br>Recibiste este correo porque alguien usó esta dirección en FinWish.</div>
</td></tr>
</table>
</body>
</html>`;
}

function textVersion(parts: { title: string; lines: string[]; code?: string; note?: string; footnote: string }): string {
  return [
    `FinWish — ${parts.title}`,
    "",
    ...parts.lines,
    ...(parts.code ? ["", `Tu código: ${parts.code}`, parts.note ?? ""] : []),
    "",
    parts.footnote,
  ]
    .join("\n")
    .trim();
}

function money(amount: string, currency: string): string {
  const value = Number(amount);
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function renderPriceAlert(
  data: Extract<EmailJobData, { type: "price-alert" }>,
  name: string,
  options: RenderOptions,
): RenderedEmail {
  const shortTitle = data.title.length > 70 ? `${data.title.slice(0, 69).trimEnd()}…` : data.title;
  const price = money(data.price, data.currency);
  const percent = priceDropPercent(data.savedPrice === null ? null : Number(data.savedPrice), Number(data.price));
  const where = data.storeName ? ` en ${data.storeName}` : "";

  const isTarget = data.kind === "TARGET" && data.desiredPrice !== null;
  const title = isTarget ? "Llegó al precio que querías" : "Bajó de precio";
  const lead = isTarget
    ? `${shortTitle} está a ${price}${where}. Querías pagar hasta ${money(data.desiredPrice!, data.userCurrency)}.`
    : `${shortTitle} está a ${price}${where}.`;
  const compare =
    percent !== null && data.savedPrice !== null
      ? `Es un ${percent} % menos que cuando lo guardaste (${money(data.savedPrice, data.currency)}).`
      : null;
  const footnote =
    "Los precios cambian sin aviso y pueden no incluir envío ni impuestos: confirmalo en la tienda. Podés apagar estos avisos desde tu Perfil en FinWish.";

  return {
    subject: isTarget ? `Llegó a tu precio: ${shortTitle}` : `Bajó${percent !== null ? ` ${percent} %` : ""}: ${shortTitle}`,
    html: layout(
      {
        preheader: compare ? `Ahora ${price}. ${compare}` : `Ahora ${price}.`,
        title,
        paragraphs: [`Hola ${name}, tenemos novedades de tu lista.`, `<strong>${escapeHtml(lead)}</strong>`, ...(compare ? [escapeHtml(compare)] : [])],
        button: { label: "Ver mi lista", href: options.webUrl },
        footnote,
      },
      options,
    ),
    text: textVersion({
      title,
      lines: [`Hola ${data.firstName}, tenemos novedades de tu lista.`, lead, ...(compare ? [compare] : []), `Miralo en ${options.webUrl}`],
      footnote,
    }),
  };
}

/**
 * El nombre lo escribe quien se registra, y puede poner el correo de otra persona: sin esto, un "nombre" con una
 * dirección web le llegaría como enlace, dentro de un correo legítimo de FinWish.
 */
export const safeName = (raw: string) =>
  raw
    .replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, " ")
    .replace(/\.(?=\S)/g, ". ") // "algo.com" deja de ser un enlace
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);

/** Arma asunto, HTML y texto plano del correo. Es una función pura: no envía nada. */
export function renderEmail(input: EmailJobData, options: RenderOptions): RenderedEmail {
  const data: EmailJobData = { ...input, firstName: safeName(input.firstName) };
  const name = escapeHtml(data.firstName.trim() || "hola");

  if (data.type === "verify-email") {
    const note = `Vence en ${data.expiresInMinutes} minutos`;
    const footnote = "Si no creaste una cuenta en FinWish, ignorá este correo: no pasa nada.";
    return {
      subject: `${data.code} es tu código de FinWish`,
      html: layout(
        {
          preheader: `Tu código de verificación: ${data.code}. ${note}.`,
          title: "Confirmá tu correo",
          paragraphs: [
            `Hola ${name}, ¡qué bueno tenerte! Ingresá este código en FinWish para activar tu cuenta y empezar a juntar para tus deseos.`,
          ],
          code: data.code,
          codeNote: note,
          footnote,
        },
        options,
      ),
      text: textVersion({
        title: "Confirmá tu correo",
        lines: [`Hola ${data.firstName}, ingresá este código en FinWish para activar tu cuenta.`],
        code: data.code,
        note,
        footnote,
      }),
    };
  }

  if (data.type === "reset-password") {
    const note = `Vence en ${data.expiresInMinutes} minutos`;
    const footnote =
      "Si no pediste cambiar tu contraseña, ignorá este correo: tu contraseña actual sigue igual. Nadie de FinWish te va a pedir este código.";
    return {
      subject: `${data.code} es tu código para cambiar la contraseña`,
      html: layout(
        {
          preheader: `Código para cambiar tu contraseña: ${data.code}. ${note}.`,
          title: "Cambiá tu contraseña",
          paragraphs: [
            `Hola ${name}, pediste cambiar la contraseña de tu cuenta. Ingresá este código en FinWish y elegí una nueva.`,
          ],
          code: data.code,
          codeNote: note,
          footnote,
        },
        options,
      ),
      text: textVersion({
        title: "Cambiá tu contraseña",
        lines: [`Hola ${data.firstName}, ingresá este código en FinWish para elegir una contraseña nueva.`],
        code: data.code,
        note,
        footnote,
      }),
    };
  }

  if (data.type === "change-email") {
    const note = `Vence en ${data.expiresInMinutes} minutos`;
    const footnote =
      "Si no pediste este cambio, ignorá este correo: no pasa nada. Nadie de FinWish te va a pedir este código.";
    return {
      subject: `${data.code} es tu código para cambiar el correo`,
      html: layout(
        {
          preheader: `Código para confirmar tu correo nuevo: ${data.code}. ${note}.`,
          title: "Confirmá tu correo nuevo",
          paragraphs: [`Hola ${name}, ingresá este código en FinWish para empezar a usar esta dirección en tu cuenta.`],
          code: data.code,
          codeNote: note,
          footnote,
        },
        options,
      ),
      text: textVersion({
        title: "Confirmá tu correo nuevo",
        lines: [`Hola ${data.firstName}, ingresá este código en FinWish para empezar a usar esta dirección en tu cuenta.`],
        code: data.code,
        note,
        footnote,
      }),
    };
  }

  if (data.type === "create-password") {
    const note = `Vence en ${data.expiresInMinutes} minutos`;
    const footnote =
      "Si no pediste crear una contraseña, ignorá este correo: tu cuenta sigue igual. Nadie de FinWish te va a pedir este código.";
    return {
      subject: `${data.code} es tu código para crear la contraseña`,
      html: layout(
        {
          preheader: `Código para crear tu contraseña: ${data.code}. ${note}.`,
          title: "Creá tu contraseña",
          paragraphs: [
            `Hola ${name}, hasta ahora entrabas solo con Google. Ingresá este código en FinWish para sumar una contraseña a tu cuenta.`,
          ],
          code: data.code,
          codeNote: note,
          footnote,
        },
        options,
      ),
      text: textVersion({
        title: "Creá tu contraseña",
        lines: [`Hola ${data.firstName}, ingresá este código en FinWish para sumar una contraseña a tu cuenta.`],
        code: data.code,
        note,
        footnote,
      }),
    };
  }

  if (data.type === "email-changed") {
    const footnote =
      "Si no fuiste vos, alguien conoce tu contraseña: cambiala en los otros sitios donde la uses. Es el último correo que mandamos a esta dirección.";
    const line = `el correo de tu cuenta cambió a ${data.newEmail}. Desde ahora entrás con ese correo. Por seguridad cerramos las sesiones de tus otros dispositivos.`;
    return {
      subject: "Cambiaste el correo de tu cuenta de FinWish",
      html: layout(
        {
          preheader: `El correo de tu cuenta cambió a ${data.newEmail}.`,
          title: "Tu correo cambió",
          paragraphs: [`Hola ${name}, ${escapeHtml(line)}`],
          footnote,
        },
        options,
      ),
      text: textVersion({ title: "Tu correo cambió", lines: [`Hola ${data.firstName}, ${line}`], footnote }),
    };
  }

  if (data.type === "price-alert") return renderPriceAlert(data, name, options);

  const footnote =
    "Si fuiste vos, no tenés que hacer nada. Si no reconocés este cambio, recuperá tu cuenta desde “Olvidé mi contraseña” ahora mismo.";
  return {
    subject: "Cambiaste tu contraseña de FinWish",
    html: layout(
      {
        preheader: "Tu contraseña se actualizó y cerramos tus sesiones abiertas.",
        title: "Contraseña actualizada",
        paragraphs: [
          `Hola ${name}, tu contraseña se cambió correctamente. Por seguridad cerramos las sesiones que tenías abiertas: la próxima vez entrá con la contraseña nueva.`,
        ],
        button: { label: "Abrir FinWish", href: options.webUrl },
        footnote,
      },
      options,
    ),
    text: textVersion({
      title: "Contraseña actualizada",
      lines: [
        `Hola ${data.firstName}, tu contraseña se cambió correctamente.`,
        "Por seguridad cerramos las sesiones que tenías abiertas.",
        `Entrá en ${options.webUrl}`,
      ],
      footnote,
    }),
  };
}
