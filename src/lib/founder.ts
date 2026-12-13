export const FOUNDER_NOTIFY_EMAIL = "brisenoamieva@gmail.com";

export function isFounderEmail(email?: string | null): boolean {
  return email?.trim().toLowerCase() === FOUNDER_NOTIFY_EMAIL;
}
