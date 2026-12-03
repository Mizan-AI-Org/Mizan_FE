/** "OUSSAMA FDIL" → "Oussama Fdil". Leaves a name that is already mixed-case alone when it has a lowercase letter. */
export function displayPersonName(value: string | null | undefined): string {
  const name = (value || "").trim();
  if (!name) return "";
  if (/[a-zà-ÿ]/.test(name) && /[A-ZÀ-Ý]/.test(name)) return name;
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1).toLocaleLowerCase())
    .join(" ");
}

type Translator = (key: string) => string;

const ROLE_KEYS = [
  "SUPER_ADMIN", "OWNER", "ADMIN", "MANAGER", "SUPERVISOR", "CHEF", "WAITER", "BARTENDER",
  "DISHWASHER", "CASHIER", "KITCHEN_HELP", "CLEANER", "RECEPTIONIST", "SECURITY", "STAFF",
];

export function roleLabel(code: string | null | undefined, t: Translator): string {
  const raw = (code || "STAFF").trim();
  const key = `roles.${raw.toUpperCase().replace(/\s+/g, "_")}`;
  const translated = t(key);
  if (translated !== key) return translated;
  return raw.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function checklistLabel(name: string, t: Translator): string {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  if (!slug) return name;
  const key = `checklists.builtin.${slug}`;
  const translated = t(key);
  return translated !== key ? translated : name;
}

export const KNOWN_ROLE_CODES = ROLE_KEYS;
