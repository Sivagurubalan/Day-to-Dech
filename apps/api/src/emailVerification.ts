import dns from "dns/promises";

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  reason?: string;
}

const STRICT_EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

const BLOCKED_DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "10minutemail.com",
  "yopmail.com",
  "trashmail.com",
]);

/**
 * Validates email syntax cleanly and rejects domains known to have zero mail exchange records
 * when DNS resolution explicitly confirms NXDOMAIN/ENODATA without transient timeouts.
 */
export async function validateEmailForAuth(
  rawEmail: string,
  options: { checkMx?: boolean } = {},
): Promise<EmailValidationResult> {
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized || normalized.length > 160) {
    return { valid: false, normalized, reason: "Enter a valid email address." };
  }

  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf("@")) {
    return { valid: false, normalized, reason: "Enter a valid email address." };
  }

  const localPart = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    domain.includes("..") ||
    !STRICT_EMAIL_RE.test(normalized)
  ) {
    return { valid: false, normalized, reason: "Email format is invalid." };
  }

  const labels = domain.split(".");
  const tld = labels[labels.length - 1] || "";
  if (tld.length < 2 || !/^[a-z]{2,24}$/.test(tld)) {
    return { valid: false, normalized, reason: "Email domain TLD is invalid." };
  }

  if (BLOCKED_DISPOSABLE_DOMAINS.has(domain)) {
    return {
      valid: false,
      normalized,
      reason: "Disposable email addresses are not allowed. Use a real inbox.",
    };
  }

  if (options.checkMx !== false && process.env.NODE_ENV !== "test") {
    try {
      const mxPromise = dns.resolveMx(domain);
      const timeoutPromise = new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), 2200),
      );
      const records = await Promise.race([mxPromise, timeoutPromise]);
      if (Array.isArray(records) && records.length === 0) {
        return {
          valid: false,
          normalized,
          reason: `The domain "${domain}" has no mail servers configured.`,
        };
      }
    } catch (err: any) {
      const code = String(err?.code || "");
      if (code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN") {
        // Fallback check for A record (RFC 5321 fallback) before rejecting
        try {
          const v4 = await dns.resolve4(domain);
          if (!v4 || v4.length === 0) {
            return {
              valid: false,
              normalized,
              reason: `The email domain "${domain}" does not exist or cannot receive mail.`,
            };
          }
        } catch (err2: any) {
          const code2 = String(err2?.code || "");
          if (code2 === "ENOTFOUND" || code2 === "ENODATA" || code2 === "NXDOMAIN") {
            return {
              valid: false,
              normalized,
              reason: `The email domain "${domain}" could not be found. Check for typos.`,
            };
          }
        }
      }
      // Network/DNS timeout or offline environment: allow proceeding to ownership verification
    }
  }

  return { valid: true, normalized };
}

export interface SendVerificationEmailParams {
  email: string;
  name?: string | null;
  code: string;
  verificationUrl?: string;
}

/**
 * Optional transactional email sender using Resend API when RESEND_API_KEY is configured
 * in apps/api/.env.local alongside verified EMAIL_FROM sender.
 */
export async function sendTransactionalVerificationEmail(
  params: SendVerificationEmailParams,
): Promise<{ delivered: boolean; provider: "resend" | "unconfigured"; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = (process.env.EMAIL_FROM || "Day-to-Dech <onboarding@resend.dev>").trim();
  if (!apiKey) {
    return { delivered: false, provider: "unconfigured" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const safeName = params.name?.trim() || "there";
    const linkSection = params.verificationUrl
      ? `<p style="margin:18px 0;"><a href="${params.verificationUrl}" style="display:inline-block;padding:12px 20px;background:#0284C7;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Verify Email Address</a></p>`
      : "";
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111827;">
        <h2 style="margin:0 0 12px;">Confirm your Day-to-Dech email</h2>
        <p>Hi ${safeName},</p>
        <p>Use this 6-digit verification code (valid for 15 minutes) to activate your account:</p>
        <div style="font-size:28px;font-weight:800;letter-spacing:6px;padding:14px 18px;background:#F3F4F6;border-radius:10px;display:inline-block;margin:8px 0;">
          ${params.code}
        </div>
        ${linkSection}
        <p style="font-size:12px;color:#6B7280;margin-top:20px;">If you did not create a Day-to-Dech account, you can safely ignore this message.</p>
      </div>
    `;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        from,
        to: [params.email],
        subject: `${params.code} is your Day-to-Dech verification code`,
        html,
      }),
    });
    clearTimeout(timer);
    if (!res.ok) {
      const errJson: any = await res.json().catch(() => ({}));
      return {
        delivered: false,
        provider: "resend",
        error: errJson?.message || `Email provider error (${res.status})`,
      };
    }
    return { delivered: true, provider: "resend" };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      delivered: false,
      provider: "resend",
      error: err?.message || "Email delivery timed out.",
    };
  }
}
