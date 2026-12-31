import type { SupabaseClient } from "@supabase/supabase-js";

const LABEL_BUCKET = "wine-labels";
const PAGE = 100;

/**
 * Deletes a user for good. Photos go first: if they fail, the account is still
 * there and the person can try again. The cellar, history, profile and messages
 * go with the user (on delete cascade); usage events stay without an owner.
 */
export async function deleteAccount(admin: SupabaseClient, userId: string): Promise<void> {
  const bucket = admin.storage.from(LABEL_BUCKET);
  for (;;) {
    const { data, error } = await bucket.list(userId, { limit: PAGE });
    if (error) throw new Error(`photos list: ${error.message}`);
    if (!data?.length) break;
    const { data: removed, error: removeError } = await bucket.remove(
      data.map((file) => `${userId}/${file.name}`)
    );
    if (removeError) throw new Error(`photos remove: ${removeError.message}`);
    if (!removed?.length) throw new Error("photos remove: nothing removed");
  }

  // A code without owner counts as a founder code, so it must not stay active.
  const { error: inviteError } = await admin
    .from("invite_codes")
    .update({ active: false })
    .eq("owner_user_id", userId);
  if (inviteError) console.warn("[delete-account] invite code:", inviteError.message);

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(`user: ${error.message}`);
}
