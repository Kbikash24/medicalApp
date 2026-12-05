// Indian users usually type a 10-digit number; Clerk needs E.164 (+<country><number>).
export function toE164(input: string): string {
  const compact = input.replace(/[\s\-()]/g, "");
  if (compact.startsWith("+")) return compact;
  if (/^\d{10}$/.test(compact)) return `+91${compact}`;
  if (/^91\d{10}$/.test(compact)) return `+${compact}`;
  return compact;
}
