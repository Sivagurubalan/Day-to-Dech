export function normalizePhoneNumber(raw: string): string | null {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  if (hasPlus) return `+${digits}`;
  // Default 10-digit numbers cleanly with +91 or +1? Keep explicit +digits if >=11 else +91?
  // Safer: preserve explicit country prefix or prepend +91 only? Better: require '+' or keep '+' prefix + digits consistently!
  return `+${digits}`;
}

export async function sendMobileSms(params: {
  phoneNumber: string;
  message: string;
}): Promise<{ delivered: boolean; provider: "twilio" | "local-dev"; error?: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();

  if (!accountSid || !authToken || !fromNumber) {
    return {
      delivered: false,
      provider: "local-dev",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const form = new URLSearchParams({
      To: params.phoneNumber,
      From: fromNumber,
      Body: params.message,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    if (!res.ok) {
      return {
        delivered: false,
        provider: "twilio",
        error: `SMS provider status ${res.status}`,
      };
    }
    return { delivered: true, provider: "twilio" };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      delivered: false,
      provider: "twilio",
      error: err?.message || "SMS carrier timeout",
    };
  }
}
