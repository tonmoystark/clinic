export type WhatsAppAlertPayload =
  | {
      type: "BOOKING_CONFIRMED";
      patientName?: string;
      tokenNumber: number;
      branchName: string;
      appointmentDate: string;
      scheduledTime?: string | null;
    }
  | {
      type: "QUEUE_PROXIMITY";
      patientName?: string;
      tokenNumber: number;
      currentTokenNumber: number;
      branchName: string;
      tokensAhead?: number;
    }
  | {
      type: "BRANCH_SHIFTED";
      patientName?: string;
      newTokenNumber: number;
      newBranchName: string;
      newBranchAddress: string;
      appointmentDate: string;
      scheduledTime?: string | null;
    }
  | {
      type: "CUSTOM";
      message: string;
    };

export interface SendWhatsAppAlertParams {
  to: string;
  whatsappOptIn?: boolean;
  payload: WhatsAppAlertPayload;
}

export interface WhatsAppAlertResult {
  sent: boolean;
  skipped?: boolean;
  reason?: string;
}

const REQUEST_TIMEOUT_MS = 5000;

/**
 * Normalizes a phone number to international digits-only format suitable for
 * WhatsApp APIs. Converts local Bangladesh numbers (`01XXXXXXXXX`) to `8801XXXXXXXXX`.
 */
export function normalizeWhatsAppPhone(rawPhone: string): string {
  let digits = rawPhone.replace(/\D/g, "");

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  if (digits.startsWith("01") && digits.length === 11) {
    return `880${digits.slice(1)}`;
  }

  return digits;
}

export function buildWhatsAppMessage(payload: WhatsAppAlertPayload): string {
  switch (payload.type) {
    case "BOOKING_CONFIRMED": {
      const greeting = payload.patientName ? `Hello ${payload.patientName}, ` : "";
      const timePart = payload.scheduledTime
        ? ` at est. ${payload.scheduledTime}`
        : "";
      return `${greeting}your appointment token #${payload.tokenNumber} is confirmed for ${payload.branchName} on ${payload.appointmentDate}${timePart}.`;
    }
    case "QUEUE_PROXIMITY": {
      const greeting = payload.patientName ? `Hello ${payload.patientName}, ` : "";
      const ahead = payload.tokensAhead ?? Math.max(payload.tokenNumber - payload.currentTokenNumber, 1);
      return `${greeting}your turn at ${payload.branchName} is approaching! Token #${payload.currentTokenNumber} is currently being served and your token #${payload.tokenNumber} is ${ahead} away. Please be ready.`;
    }
    case "BRANCH_SHIFTED": {
      const greeting = payload.patientName ? `Hello ${payload.patientName}, ` : "";
      const timePart = payload.scheduledTime
        ? ` (est. ${payload.scheduledTime})`
        : "";
      return `${greeting}your appointment on ${payload.appointmentDate} has been shifted to ${payload.newBranchName} (${payload.newBranchAddress}). Your new token number is #${payload.newTokenNumber}${timePart}.`;
    }
    case "CUSTOM":
      return payload.message;
  }
}

async function sendViaMetaCloudApi(
  toDigits: string,
  bodyText: string,
): Promise<WhatsAppAlertResult> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

  if (!phoneNumberId || !accessToken) {
    return {
      sent: false,
      skipped: true,
      reason: "WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN not configured",
    };
  }

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "text",
        text: {
          preview_url: false,
          body: bodyText,
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    console.error(
      `[WHATSAPP_META_ERROR] HTTP ${response.status}: ${errorText}`,
    );
    return { sent: false, reason: `Meta API returned ${response.status}` };
  }

  return { sent: true };
}

async function sendViaTwilioApi(
  toDigits: string,
  bodyText: string,
): Promise<WhatsAppAlertResult> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_WHATSAPP_FROM;

  if (!accountSid || !authToken || !fromNumber) {
    return {
      sent: false,
      skipped: true,
      reason: "Twilio WhatsApp environment variables not configured",
    };
  }

  const from = fromNumber.startsWith("whatsapp:")
    ? fromNumber
    : `whatsapp:${fromNumber}`;
  const to = `whatsapp:+${toDigits}`;

  const formBody = new URLSearchParams({
    From: from,
    To: to,
    Body: bodyText,
  });

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formBody.toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    console.error(
      `[WHATSAPP_TWILIO_ERROR] HTTP ${response.status}: ${errorText}`,
    );
    return { sent: false, reason: `Twilio API returned ${response.status}` };
  }

  return { sent: true };
}

/**
 * Safely sends a WhatsApp notification. Always catches errors and respects a
 * strict timeout so a provider failure can never break a token booking request.
 */
export async function sendWhatsAppAlert(
  params: SendWhatsAppAlertParams,
): Promise<WhatsAppAlertResult> {
  try {
    if (params.whatsappOptIn === false) {
      return { sent: false, skipped: true, reason: "Patient opted out" };
    }

    const toDigits = normalizeWhatsAppPhone(params.to);
    if (!toDigits) {
      return { sent: false, skipped: true, reason: "Invalid recipient phone" };
    }

    const message = buildWhatsAppMessage(params.payload);
    const provider = (process.env.WHATSAPP_PROVIDER ?? "meta").toLowerCase();

    if (provider === "twilio") {
      return await sendViaTwilioApi(toDigits, message);
    }

    return await sendViaMetaCloudApi(toDigits, message);
  } catch (error) {
    console.error("[WHATSAPP_ERROR] Failed to send WhatsApp alert:", error);
    return {
      sent: false,
      reason: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Non-blocking fire-and-forget wrapper around `sendWhatsAppAlert`.
 */
export function dispatchWhatsAppAlert(params: SendWhatsAppAlertParams): void {
  void sendWhatsAppAlert(params);
}
