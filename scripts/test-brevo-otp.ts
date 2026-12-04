import fs from "node:fs";
import {
  isBrevoConfigured,
  OTP_EXPIRATION_MINUTES,
  sendDigitalIdOtpEmail,
} from "../src/lib/email";

function loadEnvLocal() {
  if (!fs.existsSync(".env.local")) return;
  const content = fs.readFileSync(".env.local", "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    const val = rawVal.replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const targetEmail = process.argv[2]?.trim();
  if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    console.error("Usage: npx tsx scripts/test-brevo-otp.ts <authorized-test-email>");
    process.exit(1);
  }

  if (!isBrevoConfigured()) {
    console.error("BREVO_API_KEY and BREVO_FROM_EMAIL must be configured in .env.local.");
    process.exit(1);
  }

  const res = await sendDigitalIdOtpEmail({
    toEmail: targetEmail,
    firstName: "Test Member",
    recipientName: "Test Member",
    membershipNumber: "4H-TEST-0001",
    otp: "482913",
    expiresInMinutes: OTP_EXPIRATION_MINUTES,
  });

  console.log(
    JSON.stringify({
      ok: true,
      recipient: targetEmail,
      fromEmail: process.env.BREVO_FROM_EMAIL,
      messageId: res.messageId,
    })
  );
}

main().catch((err) => {
  console.error("Brevo test failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
