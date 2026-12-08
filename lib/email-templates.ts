function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface EmailLayoutParams {
  preheader: string;
  badgeText: string;
  heading: string;
  greetingName: string;
  paragraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  highlights?: string[];
  securityNote: string;
}

function renderBrandedEmailLayout({
  preheader,
  badgeText,
  heading,
  greetingName,
  paragraphs,
  ctaLabel,
  ctaUrl,
  highlights,
  securityNote,
}: EmailLayoutParams): string {
  const safeName = escapeHtml(greetingName.trim() || "Valued Patient");
  const safeUrl = escapeHtml(ctaUrl);
  const safePreheader = escapeHtml(preheader);
  const safeBadge = escapeHtml(badgeText);
  const safeHeading = escapeHtml(heading);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeSecurityNote = escapeHtml(securityNote);
  const year = new Date().getFullYear();

  const bodyParagraphsHtml = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#334155;">${escapeHtml(p)}</p>`,
    )
    .join("");

  const highlightsHtml =
    highlights && highlights.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 24px 0;background-color:#f0fdfa;border:1px solid #ccfbf1;border-radius:10px;">
          <tr>
            <td style="padding:16px 20px;">
              <p style="margin:0 0 10px 0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0f766e;">
                With your verified account you can
              </p>
              <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7;color:#1e293b;">
                ${highlights.map((item) => `<li style="margin:0 0 4px 0;">${escapeHtml(item)}</li>`).join("")}
              </ul>
            </td>
          </tr>
        </table>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeHeading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <!-- Hidden Inbox Preheader -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      ${safePreheader}
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
            <!-- Top Brand Header -->
            <tr>
              <td style="background-color:#0f766e;padding:28px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td>
                      <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#99f6e4;">
                        ${safeBadge}
                      </p>
                      <h1 style="margin:0;font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">
                        Shuvo Clinic
                      </h1>
                      <p style="margin:4px 0 0 0;font-size:13px;color:#ccfbf1;">
                        Multi-Branch Specialist Chamber &amp; Patient Portal
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:32px;">
                <h2 style="margin:0 0 14px 0;font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">
                  ${safeHeading}
                </h2>
                <p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#0f172a;">
                  Dear <strong>${safeName}</strong>,
                </p>

                ${bodyParagraphsHtml}
                ${highlightsHtml}

                <!-- Primary CTA Button -->
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0;">
                  <tr>
                    <td align="center" style="border-radius:8px;background-color:#0f766e;">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                        ${safeCtaLabel}
                      </a>
                    </td>
                  </tr>
                </table>

                <!-- Fallback Link -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 0 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                  <tr>
                    <td style="padding:14px 16px;">
                      <p style="margin:0 0 6px 0;font-size:12px;font-weight:600;color:#475569;">
                        Button not working? Copy and paste this link into your browser:
                      </p>
                      <p style="margin:0;font-size:12px;line-height:1.5;word-break:break-all;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;color:#0f766e;">
                        <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;text-decoration:underline;">${safeUrl}</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Security Notice -->
                <p style="margin:24px 0 0 0;font-size:13px;line-height:1.6;color:#64748b;">
                  ${safeSecurityNote}
                </p>

                <p style="margin:20px 0 0 0;font-size:14px;line-height:1.6;color:#334155;">
                  Warm regards,<br />
                  <strong style="color:#0f172a;">The Shuvo Clinic Care Team</strong>
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;text-align:center;">
                <p style="margin:0 0 4px 0;font-size:12px;color:#64748b;">
                  &copy; ${year} Shuvo Clinic. All rights reserved.
                </p>
                <p style="margin:0;font-size:11px;color:#94a3b8;">
                  This is an automated security email from Shuvo Clinic. Please do not reply directly to this message.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildVerificationEmail(params: {
  name?: string | null;
  url: string;
}): { subject: string; html: string; text: string } {
  const displayName = params.name?.trim() || "Valued Patient";

  const subject = "Verify your email address — Shuvo Clinic";

  const html = renderBrandedEmailLayout({
    preheader:
      "Confirm your email address to activate your Shuvo Clinic account and book appointments online.",
    badgeText: "Account Verification",
    heading: "Welcome to Shuvo Clinic — Please verify your email",
    greetingName: displayName,
    paragraphs: [
      "Thank you for registering with Shuvo Clinic. To protect your medical records and activate your account, please confirm your email address by clicking the button below.",
    ],
    highlights: [
      "Book chamber appointments and receive instant digital tokens",
      "Track live waiting room queues and estimated turn times in real time",
      "Access and print your A4 digital prescriptions and medical reports anytime",
    ],
    ctaLabel: "Verify Email Address",
    ctaUrl: params.url,
    securityNote:
      "For your security, this verification link will expire automatically. If you did not create a Shuvo Clinic account, you may safely disregard this message.",
  });

  const text = [
    `Dear ${displayName},`,
    "",
    "Welcome to Shuvo Clinic!",
    "",
    "Thank you for creating an account with us. To protect your medical records and activate your account, please verify your email address using the link below:",
    "",
    params.url,
    "",
    "Once verified, you can book chamber appointments, track live waiting room queues, and access your digital prescriptions and medical reports anytime.",
    "",
    "If you did not create a Shuvo Clinic account, you can safely ignore this email.",
    "",
    "Warm regards,",
    "The Shuvo Clinic Care Team",
  ].join("\n");

  return { subject, html, text };
}

export function buildPasswordResetEmail(params: {
  name?: string | null;
  url: string;
}): { subject: string; html: string; text: string } {
  const displayName = params.name?.trim() || "Valued User";

  const subject = "Reset your password — Shuvo Clinic";

  const html = renderBrandedEmailLayout({
    preheader:
      "We received a request to reset the password for your Shuvo Clinic account.",
    badgeText: "Password Security",
    heading: "Reset your Shuvo Clinic password",
    greetingName: displayName,
    paragraphs: [
      "We received a request to reset the password associated with your Shuvo Clinic account. Click the button below to choose a new password.",
    ],
    ctaLabel: "Reset Password",
    ctaUrl: params.url,
    securityNote:
      "This password reset link is valid for a limited time. If you did not request a password reset, please ignore this email — your current password will remain unchanged.",
  });

  const text = [
    `Dear ${displayName},`,
    "",
    "We received a request to reset the password for your Shuvo Clinic account.",
    "",
    "Use the link below to set a new password:",
    "",
    params.url,
    "",
    "If you did not request this change, you can safely ignore this email and your password will remain unchanged.",
    "",
    "Warm regards,",
    "The Shuvo Clinic Care Team",
  ].join("\n");

  return { subject, html, text };
}

export function buildPasswordResetOtpEmail(params: {
  otp: string;
  expiresMinutes?: number;
}): { subject: string; html: string; text: string } {
  const expiresMinutes = params.expiresMinutes ?? 10;
  const safeOtp = escapeHtml(params.otp);
  const year = new Date().getFullYear();

  const subject = `${params.otp} is your Shuvo Clinic password reset code`;

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Password Reset Verification Code</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      Use verification code ${safeOtp} to reset your Shuvo Clinic password. Valid for ${expiresMinutes} minutes.
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
            <tr>
              <td style="background-color:#0f766e;padding:28px 32px;">
                <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#99f6e4;">
                  Password Security
                </p>
                <h1 style="margin:0;font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">
                  Shuvo Clinic
                </h1>
                <p style="margin:4px 0 0 0;font-size:13px;color:#ccfbf1;">
                  Multi-Branch Specialist Chamber &amp; Patient Portal
                </p>
              </td>
            </tr>

            <tr>
              <td style="padding:32px;">
                <h2 style="margin:0 0 14px 0;font-size:20px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">
                  Your password reset verification code
                </h2>
                <p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#334155;">
                  We received a request to reset the password for your Shuvo Clinic account. Enter the 6-digit verification code below to set a new password:
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;background-color:#f0fdfa;border:2px solid #0f766e;border-radius:12px;">
                  <tr>
                    <td align="center" style="padding:22px 16px;">
                      <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#0f766e;">
                        Verification Code
                      </p>
                      <p style="margin:0;font-size:34px;font-weight:700;letter-spacing:0.32em;padding-left:0.32em;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;color:#0f172a;">
                        ${safeOtp}
                      </p>
                      <p style="margin:10px 0 0 0;font-size:12px;color:#475569;">
                        Expires in ${expiresMinutes} minutes
                      </p>
                    </td>
                  </tr>
                </table>

                <p style="margin:20px 0 0 0;font-size:13px;line-height:1.6;color:#64748b;">
                  For your security, never share this code with anyone — Shuvo Clinic staff will never ask for your verification code. If you did not request a password reset, you can safely ignore this email.
                </p>

                <p style="margin:20px 0 0 0;font-size:14px;line-height:1.6;color:#334155;">
                  Warm regards,<br />
                  <strong style="color:#0f172a;">The Shuvo Clinic Care Team</strong>
                </p>
              </td>
            </tr>

            <tr>
              <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;text-align:center;">
                <p style="margin:0 0 4px 0;font-size:12px;color:#64748b;">
                  &copy; ${year} Shuvo Clinic. All rights reserved.
                </p>
                <p style="margin:0;font-size:11px;color:#94a3b8;">
                  This is an automated security email from Shuvo Clinic. Please do not reply directly to this message.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    "Shuvo Clinic — Password Reset Verification Code",
    "",
    "We received a request to reset the password for your Shuvo Clinic account.",
    "",
    `Your 6-digit verification code is: ${params.otp}`,
    "",
    `This code expires in ${expiresMinutes} minutes. Never share this code with anyone.`,
    "",
    "If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.",
    "",
    "Warm regards,",
    "The Shuvo Clinic Care Team",
  ].join("\n");

  return { subject, html, text };
}
