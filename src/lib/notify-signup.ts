import { FOUNDER_NOTIFY_EMAIL } from "@/lib/founder";

export type SignupNotifyPayload = {
  email: string;
  displayName?: string | null;
  provider?: string;
  userId?: string;
};

/** Best-effort in-memory dedupe (per isolate). */
const recent = new Map<string, number>();
const DEDUPE_MS = 60 * 60 * 1000;

function alreadyNotified(email: string): boolean {
  const key = email.trim().toLowerCase();
  const now = Date.now();
  const prev = recent.get(key);
  if (prev && now - prev < DEDUPE_MS) return true;
  recent.set(key, now);
  // prune
  if (recent.size > 500) {
    for (const [k, t] of recent) {
      if (now - t > DEDUPE_MS) recent.delete(k);
    }
  }
  return false;
}

function formatMessage(p: SignupNotifyPayload): string {
  const name = p.displayName?.trim() || "Sin nombre";
  const provider = p.provider?.trim() || "email";
  return [
    "Nueva cuenta en Cavatale",
    `Nombre: ${name}`,
    `Email: ${p.email}`,
    `Vía: ${provider}`,
    p.userId ? `Id: ${p.userId}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

async function sendDiscordOrSlack(
  webhookUrl: string,
  text: string
): Promise<void> {
  const isSlack = /hooks\.slack\.com/i.test(webhookUrl);
  const body = isSlack
    ? { text }
    : {
        // Discord (and many generic webhooks)
        content: text,
      };
  await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function founderEmail(): string {
  return process.env.FOUNDER_NOTIFY_EMAIL?.trim() || FOUNDER_NOTIFY_EMAIL;
}

async function sendResendEmail(
  text: string,
  subject: string,
  replyTo?: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY missing");
  }

  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || "Cavatale <onboarding@resend.dev>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [founderEmail()],
      subject,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
}

/** Free fallback when Resend is not configured (FormSubmit). */
async function sendFormSubmitEmail(
  text: string,
  subject: string,
  replyTo?: string,
  source = "Cavatale signup",
  fields?: Record<string, string>
): Promise<void> {
  const to = founderEmail();
  const params = new URLSearchParams();
  params.set("_subject", subject);
  params.set("_template", "table");
  params.set("_captcha", "false");
  params.set("message", text);
  params.set("source", source);
  if (fields) {
    for (const [k, v] of Object.entries(fields)) params.set(k, v);
  }
  if (replyTo) {
    params.set("_replyto", replyTo);
    params.set("email", replyTo);
  }

  const encoded = encodeURIComponent(to);
  const attempts: { url: string; headers: Record<string, string>; body: string }[] =
    [
      {
        url: `https://formsubmit.co/${encoded}`,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: params.toString(),
      },
      {
        url: `https://formsubmit.co/ajax/${encoded}`,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          _subject: subject,
          _template: "table",
          _captcha: "false",
          message: text,
          source,
          ...fields,
          ...(replyTo ? { _replyto: replyTo, email: replyTo } : {}),
        }),
      },
    ];

  let lastError = "FormSubmit failed";
  for (const attempt of attempts) {
    const res = await fetch(attempt.url, {
      method: "POST",
      headers: attempt.headers,
      body: attempt.body,
      redirect: "follow",
    });
    const body = await res.text().catch(() => "");
    if (!res.ok) {
      lastError = `FormSubmit ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`;
      continue;
    }
    try {
      const parsed = JSON.parse(body) as { success?: string | boolean };
      if (parsed.success === "false" || parsed.success === false) {
        lastError = `FormSubmit rejected: ${body.slice(0, 200)}`;
        continue;
      }
    } catch {
      /* HTML thank-you page still counts as delivered */
    }
    return;
  }
  throw new Error(lastError);
}

/**
 * Notify the founder that someone created an account.
 * Prefer RESEND_API_KEY; otherwise FormSubmit → FOUNDER_NOTIFY_EMAIL / default Gmail.
 * Optional SIGNUP_WEBHOOK_URL (Discord/Slack).
 */
export async function notifyNewSignup(
  payload: SignupNotifyPayload
): Promise<{ sent: boolean; reason?: string }> {
  const email = payload.email?.trim();
  if (!email) return { sent: false, reason: "missing email" };

  if (alreadyNotified(email)) {
    return { sent: false, reason: "deduped" };
  }

  const webhook = process.env.SIGNUP_WEBHOOK_URL?.trim();
  const canResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const subject = `Nueva cuenta Cavatale · ${email}`;
  const text = formatMessage({ ...payload, email });
  const jobs: Promise<unknown>[] = [];

  if (webhook) {
    jobs.push(sendDiscordOrSlack(webhook, text));
  }
  const name = payload.displayName?.trim() || "Sin nombre";
  const provider = payload.provider?.trim() || "email";
  const fields = {
    Nombre: name,
    Correo: email,
    Via: provider,
  };
  if (canResend) {
    jobs.push(sendResendEmail(text, subject, email));
  } else {
    jobs.push(sendFormSubmitEmail(text, subject, email, "Cavatale signup", fields));
  }

  const results = await Promise.allSettled(jobs);
  for (const r of results) {
    if (r.status === "rejected") {
      console.warn("[notify-signup] channel failed", r.reason);
    }
  }
  const ok = results.some((r) => r.status === "fulfilled");
  return ok ? { sent: true } : { sent: false, reason: "all channels failed" };
}

/** A note from a signed-in person, delivered to the founder's existing inbox. */
export async function notifyFounder(input: {
  subject: string;
  text: string;
  replyTo?: string | null;
}): Promise<{ sent: boolean }> {
  const replyTo = input.replyTo?.trim() || undefined;
  const canResend = Boolean(process.env.RESEND_API_KEY?.trim());
  if (canResend) {
    try {
      await sendResendEmail(input.text, input.subject, replyTo);
      return { sent: true };
    } catch (e) {
      console.warn("[founder-mail] resend failed", e);
    }
  }
  try {
    await sendFormSubmitEmail(input.text, input.subject, replyTo, "Cavatale");
    return { sent: true };
  } catch (e) {
    console.warn("[founder-mail] fallback failed", e);
    return { sent: false };
  }
}

export function isRecentlyCreatedUser(createdAt: string | undefined): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  if (!Number.isFinite(t)) return false;
  return Date.now() - t < 7 * 24 * 60 * 60 * 1000;
}
