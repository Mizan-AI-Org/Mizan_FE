/** People in lists are a name and a business. Contact details stay on the person's own page. */
export const NO_NAME = "No name";

/** Some accounts were saved with an email or a phone number as the name: that is contact detail, not a name. */
export function personName(...parts: (string | null | undefined)[]): string {
  const name = parts.map((p) => (p ?? "").trim()).filter(Boolean).join(" ");
  return !name || name.includes("@") || name.replace(/\D/g, "").length >= 7 ? NO_NAME : name;
}

export function plainWord(value: string | null | undefined): string {
  const text = (value ?? "").replace(/_/g, " ").trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : "Not recorded";
}

const CHANNELS: Record<string, string> = { whatsapp: "WhatsApp", web: "Web app", dashboard: "Web app", mobile: "Phone app", in_app: "In the app" };
export const channelName = (value: string | null | undefined) => CHANNELS[value ?? ""] ?? plainWord(value);
