/**
 * The Meterline contact link shown in the high-savings call to action and in
 * the report email. It comes from NEXT_PUBLIC_METERLINE_CONTACT_URL and is
 * never invented: when it is unset or unsafe, callers show no link at all.
 *
 * Only https: and mailto: links are accepted, so a bad value can never become
 * a javascript: or data: link.
 */
export function getMeterlineContactUrl(
  raw: string | undefined = process.env.NEXT_PUBLIC_METERLINE_CONTACT_URL,
): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "mailto:") return url.toString();
  } catch {
    // fall through
  }
  return null;
}
