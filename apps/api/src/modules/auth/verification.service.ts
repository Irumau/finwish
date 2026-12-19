import { enqueueEmail } from "../../queues/email.queue";
import { issueOtp, OTP_TTL_MINUTES } from "./otp.service";

/** Genera el código de verificación y encola el correo. Lo usan el registro, el reenvío y el cambio de correo. */
export async function sendVerificationCode(user: { email: string; firstName: string }) {
  const code = await issueOtp("verify", user.email);
  if (!code) return; // todavía rige la espera de 60 s: ya hay un código reciente en camino
  await enqueueEmail({
    type: "verify-email",
    to: user.email,
    firstName: user.firstName,
    code,
    expiresInMinutes: OTP_TTL_MINUTES,
  });
}
