/** Built-in People-profile roles and the department each one belongs to. Never leave department empty. */

export const PROFILE_ROLE_CODES = [
  "SUPER_ADMIN",
  "ADMIN",
  "OWNER",
  "MANAGER",
  "CHEF",
  "WAITER",
  "KITCHEN_HELP",
  "DISHWASHER",
  "BARTENDER",
  "RECEPTIONIST",
  "CASHIER",
  "CLEANER",
  "SECURITY",
] as const;

export const PROFILE_DEPARTMENTS = [
  "Management",
  "Kitchen",
  "Front of House",
  "Operations",
  "Service",
  "Bar",
] as const;

export const DEFAULT_DEPARTMENT = "Operations";

export const ROLE_TO_DEPARTMENT: Record<string, string> = {
  SUPER_ADMIN: "Management",
  ADMIN: "Management",
  OWNER: "Management",
  MANAGER: "Management",
  SUPERVISOR: "Management",
  CHEF: "Kitchen",
  KITCHEN_HELP: "Kitchen",
  DISHWASHER: "Kitchen",
  WAITER: "Front of House",
  RECEPTIONIST: "Front of House",
  BARTENDER: "Bar",
  CASHIER: "Operations",
  CLEANER: "Operations",
  SECURITY: "Operations",
  STAFF: "Operations",
};

const KEYWORD_DEPARTMENTS: [string[], string][] = [
  [["kitchen", "cuisine", "chef", "cook", "pastry", "plonge", "dish", "commis", "baker"], "Kitchen"],
  [["bar", "barista", "mixolog", "barman", "barmaid"], "Bar"],
  [["wait", "serveur", "salle", "host", "reception", "front", "accueil"], "Front of House"],
  [["manager", "owner", "admin", "director", "gerant", "directeur"], "Management"],
  [["service"], "Service"],
];

export function departmentForRole(roleOrTitle: string): string {
  const raw = (roleOrTitle || "").trim();
  if (!raw) return DEFAULT_DEPARTMENT;
  const code = raw.toUpperCase().replace(/\s+/g, "_");
  if (ROLE_TO_DEPARTMENT[code]) return ROLE_TO_DEPARTMENT[code];
  const blob = raw.toLowerCase();
  for (const [keys, dept] of KEYWORD_DEPARTMENTS) {
    if (keys.some((key) => blob.includes(key))) return dept;
  }
  return DEFAULT_DEPARTMENT;
}

export function profileRoleValue(member: {
  role?: string;
  custom_role_label?: string;
  role_display?: string;
}): string {
  const label = (member.custom_role_label || "").trim();
  if (label) return label;
  const display = (member.role_display || "").trim();
  const code = (member.role || "").trim();
  if (display && display.toUpperCase().replace(/\s+/g, "_") !== code.toUpperCase()) {
    return display;
  }
  return code;
}
