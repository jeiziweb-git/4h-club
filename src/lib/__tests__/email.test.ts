import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDigitalIdOtpEmail,
  EmailDeliveryError,
  getBrevoConfig,
  isBrevoConfigured,
  OTP_EXPIRATION_MINUTES,
  sendDigitalIdOtpEmail,
} from "../email";

test("getBrevoConfig and isBrevoConfigured require BREVO_API_KEY and BREVO_FROM_EMAIL", () => {
  const prevKey = process.env.BREVO_API_KEY;
  const prevEmail = process.env.BREVO_FROM_EMAIL;
  const prevName = process.env.BREVO_FROM_NAME;

  try {
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_FROM_EMAIL;
    delete process.env.BREVO_FROM_NAME;

    assert.equal(isBrevoConfigured(), false);
    assert.equal(getBrevoConfig(), null);

    process.env.BREVO_API_KEY = "xkeysib-test-key";
    process.env.BREVO_FROM_EMAIL = "no-reply@4hclubcalapan.org";

    assert.equal(isBrevoConfigured(), true);
    assert.deepEqual(getBrevoConfig(), {
      apiKey: "xkeysib-test-key",
      fromEmail: "no-reply@4hclubcalapan.org",
      fromName: "4-H Club Calapan City Federation",
    });

    process.env.BREVO_FROM_NAME = "4-H Calapan";
    assert.equal(getBrevoConfig()?.fromName, "4-H Calapan");
  } finally {
    if (prevKey === undefined) delete process.env.BREVO_API_KEY;
    else process.env.BREVO_API_KEY = prevKey;

    if (prevEmail === undefined) delete process.env.BREVO_FROM_EMAIL;
    else process.env.BREVO_FROM_EMAIL = prevEmail;

    if (prevName === undefined) delete process.env.BREVO_FROM_NAME;
    else process.env.BREVO_FROM_NAME = prevName;
  }
});

test("buildDigitalIdOtpEmail includes 4-H branding, tagline, greeting, OTP box, expiration, and escapes HTML", () => {
  const { subject, htmlContent, textContent } = buildDigitalIdOtpEmail({
    firstName: 'Juan <Test> & "Member"',
    membershipNumber: "4H-20261204001",
    otp: "482913",
    expiresInMinutes: OTP_EXPIRATION_MINUTES,
    assetBaseUrl: "https://4hclubcalapan.org",
  });

  assert.equal(subject, "Your 4-H Digital ID Verification Code");
  assert.ok(htmlContent.includes("4-H Club Calapan City Federation"));
  assert.ok(htmlContent.includes("ANGAT KABATAAN, SAKALAPAN!"));
  assert.ok(htmlContent.includes("Verify Your Digital ID"));
  assert.ok(htmlContent.includes("https://4hclubcalapan.org/images/4h-calapan-logo.png"));
  assert.ok(htmlContent.includes("#19452E"));
  assert.ok(htmlContent.includes("#FFFEF9"));
  assert.ok(htmlContent.includes("#F0F5EB"));
  assert.ok(htmlContent.includes("482913"));
  assert.ok(htmlContent.includes("10 minutes"));
  assert.ok(htmlContent.includes("Make the Best Better"));
  assert.ok(htmlContent.includes("Learning by Doing"));
  assert.ok(htmlContent.includes("https://4hclubcalapan.org"));
  assert.ok(htmlContent.includes("Juan &lt;Test&gt; &amp; &quot;Member&quot;"));
  assert.ok(textContent.includes("482913"));
  assert.ok(textContent.includes("10 minutes"));
});

test("sendDigitalIdOtpEmail posts to Brevo v3 API and throws EmailDeliveryError on rejection", async () => {
  const prevKey = process.env.BREVO_API_KEY;
  const prevEmail = process.env.BREVO_FROM_EMAIL;
  const prevName = process.env.BREVO_FROM_NAME;

  try {
    process.env.BREVO_API_KEY = "xkeysib-test-key";
    process.env.BREVO_FROM_EMAIL = "no-reply@4hclubcalapan.org";
    process.env.BREVO_FROM_NAME = "4-H Club Calapan City Federation";

    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const mockSuccessFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ messageId: "<msg-123@brevo>" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    };

    const result = await sendDigitalIdOtpEmail(
      {
        toEmail: "member@example.com",
        firstName: "Maria",
        recipientName: "Maria Santos",
        membershipNumber: "4H-20261204001",
        otp: "123456",
      },
      mockSuccessFetch
    );

    assert.equal(capturedUrl, "https://api.brevo.com/v3/smtp/email");
    assert.equal(capturedInit?.method, "POST");
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers["api-key"], "xkeysib-test-key");
    const payload = JSON.parse(String(capturedInit?.body));
    assert.equal(payload.sender.email, "no-reply@4hclubcalapan.org");
    assert.equal(payload.to[0].email, "member@example.com");
    assert.deepEqual(payload.tags, ["digital-id-otp"]);
    assert.equal(result.messageId, "<msg-123@brevo>");

    const mockErrorFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: "Unauthorized sender" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });

    await assert.rejects(
      () =>
        sendDigitalIdOtpEmail(
          {
            toEmail: "member@example.com",
            firstName: "Maria",
            recipientName: "Maria Santos",
            membershipNumber: "4H-20261204001",
            otp: "123456",
          },
          mockErrorFetch
        ),
      (err: unknown) =>
        err instanceof EmailDeliveryError &&
        err.statusCode === 502 &&
        /Unauthorized sender/.test(err.message)
    );
  } finally {
    if (prevKey === undefined) delete process.env.BREVO_API_KEY;
    else process.env.BREVO_API_KEY = prevKey;

    if (prevEmail === undefined) delete process.env.BREVO_FROM_EMAIL;
    else process.env.BREVO_FROM_EMAIL = prevEmail;

    if (prevName === undefined) delete process.env.BREVO_FROM_NAME;
    else process.env.BREVO_FROM_NAME = prevName;
  }
});
