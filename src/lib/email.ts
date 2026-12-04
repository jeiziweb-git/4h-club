const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const PRODUCTION_APP_URL = "https://4hclubcalapan.org";

export const OTP_EXPIRATION_MINUTES = 10;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export interface BrevoConfig {
  apiKey: string;
  fromEmail: string;
  fromName: string;
}

export class EmailDeliveryError extends Error {
  statusCode: number;
  providerStatus?: number;
  providerCode?: string;

  constructor(
    message: string,
    statusCode = 502,
    details?: { providerStatus?: number; providerCode?: string }
  ) {
    super(message);
    this.name = "EmailDeliveryError";
    this.statusCode = statusCode;
    this.providerStatus = details?.providerStatus;
    this.providerCode = details?.providerCode;
  }
}

export function getBrevoConfig(): BrevoConfig | null {
  const apiKey = process.env.BREVO_API_KEY?.trim() || "";
  const fromEmail = process.env.BREVO_FROM_EMAIL?.trim() || "";
  const fromName =
    process.env.BREVO_FROM_NAME?.trim() || "4-H Club Calapan City Federation";

  if (!apiKey || !fromEmail) {
    return null;
  }

  return { apiKey, fromEmail, fromName };
}

export function isBrevoConfigured(): boolean {
  return getBrevoConfig() !== null;
}

export function getPublicEmailAssetBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim() || "";
  if (configured.startsWith("https://")) {
    return configured.replace(/\/+$/, "");
  }
  return PRODUCTION_APP_URL;
}

export interface TransactionalEmailInput {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent: string;
  tags?: string[];
}

export async function sendTransactionalEmail(
  input: TransactionalEmailInput,
  fetchImpl: typeof fetch = fetch
): Promise<{ messageId: string | null }> {
  const config = getBrevoConfig();
  if (!config) {
    throw new EmailDeliveryError("Brevo email service is not configured.", 503);
  }

  let response: Response;
  try {
    response = await fetchImpl(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": config.apiKey,
      },
      body: JSON.stringify({
        sender: {
          name: config.fromName,
          email: config.fromEmail,
        },
        to: [
          {
            email: input.toEmail,
            ...(input.toName ? { name: input.toName } : {}),
          },
        ],
        subject: input.subject,
        htmlContent: input.htmlContent,
        textContent: input.textContent,
        ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new EmailDeliveryError("Email provider request timed out.", 504);
    }
    throw new EmailDeliveryError("Network error communicating with email provider.", 502);
  }

  if (!response.ok) {
    let providerMessage = `Brevo API rejected request (HTTP ${response.status}).`;
    let providerCode: string | undefined;
    try {
      const errorBody = (await response.json()) as {
        message?: string;
        code?: string;
      };
      if (typeof errorBody?.code === "string" && errorBody.code.trim()) {
        providerCode = errorBody.code.trim();
      }
      if (errorBody?.message) {
        providerMessage = `Brevo delivery failed (${response.status}): ${errorBody.message}`;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new EmailDeliveryError(providerMessage, 502, {
      providerStatus: response.status,
      providerCode,
    });
  }

  let messageId: string | null = null;
  try {
    const data = (await response.json()) as { messageId?: string };
    if (typeof data?.messageId === "string") {
      messageId = data.messageId;
    }
  } catch {
    // Non-fatal if response body has no JSON
  }

  return { messageId };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildDigitalIdOtpEmail({
  firstName,
  membershipNumber,
  otp,
  expiresInMinutes = OTP_EXPIRATION_MINUTES,
  assetBaseUrl = getPublicEmailAssetBaseUrl(),
}: {
  firstName: string;
  membershipNumber: string;
  otp: string;
  expiresInMinutes?: number;
  assetBaseUrl?: string;
}): { subject: string; htmlContent: string; textContent: string } {
  const cleanFirstName = firstName.trim() || "Member";
  const safeFirstName = escapeHtml(cleanFirstName);
  const safeMemberNo = escapeHtml(membershipNumber);
  const safeOtp = escapeHtml(otp);
  const cleanBaseUrl = assetBaseUrl.replace(/\/+$/, "");
  const logoUrl = `${cleanBaseUrl}/images/4h-calapan-logo.png`;

  const subject = "Your 4-H Digital ID Verification Code";

  const textContent = [
    "4-H Club Calapan City Federation",
    "ANGAT KABATAAN, SAKALAPAN!",
    "",
    "Verify Your Digital ID",
    "",
    `Hello, ${cleanFirstName}!`,
    "",
    "We received a request to access your 4-H Digital Membership ID.",
    `Enter the verification code below on the website to continue (Credential: ${membershipNumber}):`,
    "",
    otp,
    "",
    `This code expires in ${expiresInMinutes} minutes.`,
    "",
    "If you did not request this code, you can safely ignore this email. Never share your verification code.",
    "",
    "Make the Best Better · Learning by Doing",
    "4-H Club Calapan City Federation",
    PRODUCTION_APP_URL,
  ].join("\n");

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#FFFEF9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#19452E;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E3E8DF;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background-color:#19452E;padding:22px 28px;">
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td width="52" valign="middle" style="padding-right:14px;">
                <img
                  src="${escapeHtml(logoUrl)}"
                  alt="4-H Club Calapan City Federation"
                  width="44"
                  height="44"
                  style="display:block;width:44px;height:44px;border-radius:9999px;background-color:#FFFEF9;padding:2px;border:0;"
                />
              </td>
              <td valign="middle">
                <p style="margin:0;font-size:15px;line-height:1.3;font-weight:700;color:#FFFEF9;">
                  4-H Club Calapan City Federation
                </p>
                <p style="margin:3px 0 0;font-size:11px;line-height:1.3;letter-spacing:0.12em;text-transform:uppercase;color:#DCEB97;font-weight:600;">
                  ANGAT KABATAAN, SAKALAPAN!
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:30px 28px 24px;">
          <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;font-weight:700;color:#19452E;">
            Verify Your Digital ID
          </h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1D2A22;">
            Hello, <strong>${safeFirstName}</strong>!
          </p>
          <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#2E3B32;">
            We received a request to access your 4-H Digital Membership ID
            (<span style="font-weight:600;color:#19452E;">${safeMemberNo}</span>).
          </p>
          <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#2E3B32;">
            Enter the verification code below on the website to continue.
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;">
            <tr>
              <td align="center" style="padding:20px 16px;background-color:#F0F5EB;border:1px solid #D5E2CB;border-radius:12px;">
                <span style="font-family:'Courier New',Courier,monospace;font-size:34px;line-height:1.1;font-weight:700;letter-spacing:0.26em;color:#19452E;">
                  ${safeOtp}
                </span>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#19452E;font-weight:600;">
            This code expires in ${expiresInMinutes} minutes.
          </p>
          <p style="margin:0;padding:14px 16px;background-color:#FFFEF9;border:1px solid #E8ECE4;border-radius:10px;font-size:12px;line-height:1.6;color:#4B5749;">
            If you did not request this code, you can safely ignore this email. Never share your verification code.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 28px;background-color:#FFFEF9;border-top:1px solid #E8ECE4;font-size:12px;line-height:1.6;color:#5A6858;">
          <p style="margin:0;font-weight:600;color:#19452E;">
            Make the Best Better &middot; Learning by Doing
          </p>
          <p style="margin:4px 0 0;">
            4-H Club Calapan City Federation &middot;
            <a href="${PRODUCTION_APP_URL}" style="color:#19452E;text-decoration:underline;">${PRODUCTION_APP_URL}</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, htmlContent, textContent };
}

export async function sendDigitalIdOtpEmail(
  params: {
    toEmail: string;
    firstName: string;
    recipientName?: string;
    membershipNumber: string;
    otp: string;
    expiresInMinutes?: number;
  },
  fetchImpl: typeof fetch = fetch
): Promise<{ messageId: string | null }> {
  const { subject, htmlContent, textContent } = buildDigitalIdOtpEmail(params);
  return sendTransactionalEmail(
    {
      toEmail: params.toEmail,
      toName: params.recipientName || params.firstName,
      subject,
      htmlContent,
      textContent,
      tags: ["digital-id-otp"],
    },
    fetchImpl
  );
}

export const MEMBERSHIP_APPROVAL_SUBJECT =
  "Welcome to the 4-H Club! Your Membership Is Approved";
export const DIGITAL_ID_PORTAL_URL = `${PRODUCTION_APP_URL}/membership/digital-id`;

export function classifyEmailFailureCategory(err: unknown): string {
  if (err instanceof EmailDeliveryError) {
    if (err.statusCode === 503) return "not_configured";
    if (err.statusCode === 504) return "timeout";
    if (err.message.startsWith("Network error")) return "network_error";

    const lowerMsg = err.message.toLowerCase();
    const lowerCode = (err.providerCode ?? "").toLowerCase();

    if (
      lowerMsg.includes("ip") &&
      (lowerMsg.includes("unrecogni") ||
        lowerMsg.includes("authoriz") ||
        lowerMsg.includes("whitelist") ||
        lowerMsg.includes("allow"))
    ) {
      return "unauthorized_ip";
    }
    if (err.providerStatus === 401 || lowerCode.includes("unauthorized")) {
      return "invalid_api_key";
    }
    if (err.providerStatus === 429 || lowerCode.includes("rate")) {
      return "rate_limited";
    }
    if (
      lowerMsg.includes("sender") ||
      lowerMsg.includes("domain") ||
      lowerCode.includes("sender")
    ) {
      return "sender_not_authorized";
    }
    if (err.message.startsWith("Brevo")) return "provider_rejected";
  }
  return "delivery_failed";
}

export function formatFailureCategoryLabel(
  category: string | null | undefined
): string {
  switch (category) {
    case "not_configured":
      return "Email service not configured";
    case "unauthorized_ip":
      return "Provider blocked request due to authorized IP restrictions";
    case "invalid_api_key":
      return "Provider rejected API authentication";
    case "sender_not_authorized":
      return "Sender email or domain is not authorized by provider";
    case "rate_limited":
      return "Provider rate limit reached";
    case "timeout":
      return "Email provider request timed out";
    case "network_error":
      return "Network error reaching email provider";
    case "provider_rejected":
      return "Email provider rejected the request";
    case "unknown_outcome":
      return "Previous email status could not be confirmed. Please check before resending.";
    case "tracking_update_failed":
      return "Email submitted to provider, but tracking update failed.";
    case "delivery_failed":
      return "Email delivery failed";
    default:
      return category ? "Email delivery failed" : "";
  }
}

export function buildMembershipApprovalEmail({
  firstName,
  membershipNumber,
  chapterName,
  assetBaseUrl = getPublicEmailAssetBaseUrl(),
}: {
  firstName: string;
  membershipNumber: string;
  chapterName?: string | null;
  assetBaseUrl?: string;
}): { subject: string; htmlContent: string; textContent: string } {
  const cleanFirstName = firstName.trim() || "Member";
  const cleanChapter = chapterName?.trim() || "";
  const safeFirstName = escapeHtml(cleanFirstName);
  const safeMemberNo = escapeHtml(membershipNumber);
  const safeChapter = cleanChapter ? escapeHtml(cleanChapter) : "";
  const cleanBaseUrl = assetBaseUrl.replace(/\/+$/, "");
  const logoUrl = `${cleanBaseUrl}/images/4h-calapan-logo.png`;
  const subject = MEMBERSHIP_APPROVAL_SUBJECT;

  const textLines = [
    "4-H Club Calapan City Federation",
    "ANGAT KABATAAN, SAKALAPAN!",
    "",
    "Welcome to the 4-H Club!",
    "",
    `Congratulations, ${cleanFirstName}!`,
    "",
    "Your membership application has been officially approved.",
    "Welcome to the 4-H Club Calapan City Federation!",
    "",
    "Membership Status: Approved",
    `Official Membership ID Number: ${membershipNumber}`,
    ...(cleanChapter ? [`Chapter: ${cleanChapter}`] : []),
    "",
    "Access My Digital ID:",
    DIGITAL_ID_PORTAL_URL,
    "",
    "To view your Digital Membership ID, enter your Membership ID Number and registered email to receive a one-time verification code.",
    "",
    "Make the Best Better",
    "Learning by Doing",
    "4-H Club Calapan City Federation",
    PRODUCTION_APP_URL,
  ];

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#FFFEF9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#19452E;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E3E8DF;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background-color:#19452E;padding:22px 28px;">
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td width="52" valign="middle" style="padding-right:14px;">
                <img
                  src="${escapeHtml(logoUrl)}"
                  alt="4-H Club Calapan City Federation"
                  width="44"
                  height="44"
                  style="display:block;width:44px;height:44px;border-radius:9999px;background-color:#FFFEF9;padding:2px;border:0;"
                />
              </td>
              <td valign="middle">
                <p style="margin:0;font-size:15px;line-height:1.3;font-weight:700;color:#FFFEF9;">
                  4-H Club Calapan City Federation
                </p>
                <p style="margin:3px 0 0;font-size:11px;line-height:1.3;letter-spacing:0.12em;text-transform:uppercase;color:#DCEB97;font-weight:600;">
                  ANGAT KABATAAN, SAKALAPAN!
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:30px 28px 26px;">
          <h1 style="margin:0 0 14px;font-size:23px;line-height:1.25;font-weight:700;color:#19452E;">
            Welcome to the 4-H Club!
          </h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1D2A22;">
            Congratulations, <strong>${safeFirstName}</strong>!
          </p>
          <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#2E3B32;">
            Your membership application has been officially approved.
          </p>
          <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#2E3B32;">
            Welcome to the 4-H Club Calapan City Federation!
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;background-color:#F5F4EE;border:1px solid #D5E2CB;border-radius:12px;">
            <tr>
              <td style="padding:18px 20px;">
                <p style="margin:0 0 10px;font-size:11px;line-height:1.3;letter-spacing:0.12em;text-transform:uppercase;color:#65725C;font-weight:700;">
                  Membership Status
                </p>
                <p style="margin:0 0 14px;font-size:15px;line-height:1.3;font-weight:700;color:#19452E;">
                  Approved
                </p>
                <p style="margin:0 0 4px;font-size:11px;line-height:1.3;letter-spacing:0.12em;text-transform:uppercase;color:#65725C;font-weight:700;">
                  Official Membership ID Number
                </p>
                <p style="margin:0${safeChapter ? " 0 14px" : ""};font-family:'Courier New',Courier,monospace;font-size:20px;line-height:1.25;font-weight:700;letter-spacing:0.06em;color:#19452E;">
                  ${safeMemberNo}
                </p>${
                  safeChapter
                    ? `
                <p style="margin:0 0 4px;font-size:11px;line-height:1.3;letter-spacing:0.12em;text-transform:uppercase;color:#65725C;font-weight:700;">
                  Assigned Chapter
                </p>
                <p style="margin:0;font-size:14px;line-height:1.4;font-weight:600;color:#1D2A22;">
                  ${safeChapter}
                </p>`
                    : ""
                }
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
            <tr>
              <td align="center">
                <a
                  href="${DIGITAL_ID_PORTAL_URL}"
                  target="_blank"
                  rel="noopener noreferrer"
                  style="display:inline-block;padding:13px 26px;background-color:#19452E;color:#FFFEF9;font-size:14px;font-weight:700;line-height:1.2;text-decoration:none;border-radius:9999px;"
                >
                  Access My Digital ID
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:0;padding:14px 16px;background-color:#FFFEF9;border:1px solid #E8ECE4;border-radius:10px;font-size:12px;line-height:1.6;color:#4B5749;">
            To view your Digital Membership ID, open the link above and enter your Official Membership ID Number and registered email address to verify with a one-time code.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 28px;background-color:#FFFEF9;border-top:1px solid #E8ECE4;font-size:12px;line-height:1.6;color:#5A6858;">
          <p style="margin:0;font-weight:600;color:#19452E;">
            Make the Best Better &middot; Learning by Doing
          </p>
          <p style="margin:4px 0 0;">
            4-H Club Calapan City Federation &middot;
            <a href="${PRODUCTION_APP_URL}" style="color:#19452E;text-decoration:underline;">${PRODUCTION_APP_URL}</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, htmlContent, textContent: textLines.join("\n") };
}

export async function sendMembershipApprovalEmail(
  params: {
    toEmail: string;
    firstName: string;
    recipientName?: string;
    membershipNumber: string;
    chapterName?: string | null;
  },
  fetchImpl: typeof fetch = fetch
): Promise<{ messageId: string | null }> {
  const { subject, htmlContent, textContent } =
    buildMembershipApprovalEmail(params);
  return sendTransactionalEmail(
    {
      toEmail: params.toEmail,
      toName: params.recipientName || params.firstName,
      subject,
      htmlContent,
      textContent,
      tags: ["membership-approval"],
    },
    fetchImpl
  );
}
