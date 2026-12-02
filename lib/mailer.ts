import nodemailer, { type Transporter } from "nodemailer";

const globalForMailer = globalThis as unknown as {
  mailTransporter: Transporter | null | undefined;
};

function createTransporter(): Transporter | null {
  const user = process.env.EMAIL_USER?.trim();
  const pass = process.env.EMAIL_PASS?.trim();

  if (!user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user,
      pass,
    },
  });
}

function getTransporter(): Transporter | null {
  if (globalForMailer.mailTransporter !== undefined) {
    return globalForMailer.mailTransporter;
  }

  const transporter = createTransporter();
  if (transporter && process.env.NODE_ENV !== "production") {
    globalForMailer.mailTransporter = transporter;
  }
  return transporter;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  reason?: string;
}

/**
 * Sends an email via Gmail SMTP using Nodemailer (`EMAIL_USER` & `EMAIL_PASS`).
 * Safe to call fire-and-forget — logs and returns `{ sent: false }` on failure
 * without throwing unhandled rejections.
 */
export async function sendEmail(
  params: SendEmailParams,
): Promise<SendEmailResult> {
  const user = process.env.EMAIL_USER?.trim();
  const transporter = getTransporter();

  if (!transporter || !user) {
    console.warn(
      `[MAILER_SKIPPED] EMAIL_USER or EMAIL_PASS is not configured; skipped sending "${params.subject}" to ${params.to}.`,
    );
    return {
      sent: false,
      skipped: true,
      reason: "EMAIL_USER or EMAIL_PASS is not configured",
    };
  }

  try {
    await transporter.sendMail({
      from: `"Shuvo Clinic" <${user}>`,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    return { sent: true };
  } catch (error) {
    console.error("[MAILER_ERROR] Failed to send email:", error);
    return {
      sent: false,
      reason: error instanceof Error ? error.message : "Unknown mailer error",
    };
  }
}
