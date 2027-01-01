import { sendNotification, setVapidDetails } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPushPayload, type PushPayload } from "@/lib/push-payload";

type SubRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

function vapidReady(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim() &&
      process.env.VAPID_SUBJECT?.trim()
  );
}

function configureVapid() {
  setVapidDetails(
    process.env.VAPID_SUBJECT!.trim(),
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.trim(),
    process.env.VAPID_PRIVATE_KEY!.trim()
  );
}

/** Sends one payload to every subscription of the user. Drops dead endpoints. */
export async function sendPushToUser(
  admin: SupabaseClient,
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; removed: number }> {
  if (!vapidReady()) return { sent: 0, removed: 0 };
  configureVapid();

  const { data, error } = await admin
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) throw new Error("push lookup failed");

  const rows = (data ?? []) as SubRow[];
  const body = buildPushPayload(payload);
  let sent = 0;
  let removed = 0;

  for (const row of rows) {
    try {
      await sendNotification(
        {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        body
      );
      sent += 1;
    } catch (err) {
      const status =
        err && typeof err === "object" && "statusCode" in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : 0;
      if (status === 404 || status === 410) {
        await admin.from("push_subscriptions").delete().eq("endpoint", row.endpoint);
        removed += 1;
      }
    }
  }

  return { sent, removed };
}
