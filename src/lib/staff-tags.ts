/**
 * Canonical staff-tag vocabulary (mirrors ``accounts.staff_tags`` on
 * the backend). Identity tags (Female / Male / …) plus operational
 * departments (KITCHEN / SERVICE / …). Complements ``CustomUser.role``.
 *
 * Why duplicate the list on the frontend?
 * - We want zero-network rendering of tag chips on first paint.
 * - The list is tiny, slow-moving, and the source of truth for both
 *   the backend serializer validator AND the FE pickers - keeping
 *   them in sync via a single static const is far simpler than
 *   threading a dynamic catalog API everywhere.
 *
 * If the backend ever exposes per-tenant custom tags, the runtime
 * call to ``/api/staff/tags/`` (already implemented) is the place to
 * merge that extra vocabulary in.
 */

export const IDENTITY_TAGS = ["FEMALE", "MALE", "NONBINARY"] as const;

export const DEPARTMENT_TAGS = [
    "KITCHEN",
    "SERVICE",
    "FRONT_OFFICE",
    "BACK_OFFICE",
    "PURCHASES",
    "CONTROL",
    "ADMINISTRATION",
    "MANAGEMENT",
    "HOUSEKEEPING",
    "MARKETING",
] as const;

export const STAFF_TAGS = [...IDENTITY_TAGS, ...DEPARTMENT_TAGS] as const;

export type IdentityTag = (typeof IDENTITY_TAGS)[number];
export type DepartmentTag = (typeof DEPARTMENT_TAGS)[number];
export type StaffTag = (typeof STAFF_TAGS)[number];

export const STAFF_TAG_SET: ReadonlySet<string> = new Set(STAFF_TAGS);
export const IDENTITY_TAG_SET: ReadonlySet<string> = new Set(IDENTITY_TAGS);

/**
 * Backend ``StaffRequest.category`` → ordered list of candidate
 * staff tags. Used by smart filters in the escalate modal: when a
 * manager is escalating a PURCHASE_ORDER, we can pre-filter the
 * picker to people tagged PURCHASES so the buyer is one click away.
 */
export const CATEGORY_TO_TAGS: Record<string, readonly StaffTag[]> = {
    DOCUMENT: ["ADMINISTRATION", "MANAGEMENT"],
    HR: ["ADMINISTRATION", "MANAGEMENT"],
    PAYROLL: ["ADMINISTRATION", "CONTROL", "MANAGEMENT"],
    SCHEDULING: ["MANAGEMENT", "ADMINISTRATION"],
    FINANCE: ["CONTROL", "ADMINISTRATION", "MANAGEMENT"],
    PURCHASE_ORDER: ["PURCHASES", "CONTROL", "MANAGEMENT"],
    INVENTORY: ["PURCHASES", "KITCHEN", "BACK_OFFICE"],
    MAINTENANCE: ["BACK_OFFICE", "MANAGEMENT"],
    RESERVATIONS: ["FRONT_OFFICE", "SERVICE", "MANAGEMENT"],
    OPERATIONS: ["SERVICE", "MANAGEMENT", "BACK_OFFICE"],
    MEETING: ["MANAGEMENT", "ADMINISTRATION"],
};

const DEPARTMENT_TO_TAG: Record<string, DepartmentTag> = {
    kitchen: "KITCHEN",
    cuisine: "KITCHEN",
    "front of house": "FRONT_OFFICE",
    foh: "FRONT_OFFICE",
    "front office": "FRONT_OFFICE",
    service: "SERVICE",
    salle: "SERVICE",
    bar: "SERVICE",
    management: "MANAGEMENT",
    direction: "MANAGEMENT",
    operations: "BACK_OFFICE",
    "back office": "BACK_OFFICE",
    "back of house": "BACK_OFFICE",
    boh: "BACK_OFFICE",
    housekeeping: "HOUSEKEEPING",
    purchases: "PURCHASES",
    marketing: "MARKETING",
    administration: "ADMINISTRATION",
};

export function departmentToStaffTag(department: string | null | undefined): DepartmentTag | null {
    const key = String(department || "").trim().toLowerCase().replace(/\s+/g, " ");
    return DEPARTMENT_TO_TAG[key] ?? null;
}

export function withDepartmentTag(tags: readonly string[], department: string | null | undefined): string[] {
    const extra = departmentToStaffTag(department);
    const next = extra && !tags.includes(extra) ? [...tags, extra] : [...tags];
    return normalizeStaffTags(next);
}

/**
 * Folds free-text into the canonical UPPER_SNAKE form so we can
 * accept slightly sloppier input (a copy-pasted ``"Front Office"`` or
 * ``"back-office"``) and still hit the same key. Returns ``null`` for
 * empties.
 */
export function normalizeStaffTag(value: unknown): string | null {
    if (value == null) return null;
    const text = String(value).trim();
    if (!text) return null;
    return text.toUpperCase().replace(/[\s-]+/g, "_").replace(/_{2,}/g, "_");
}

export function isCanonicalStaffTag(value: unknown): value is StaffTag {
    const tag = normalizeStaffTag(value);
    return tag !== null && STAFF_TAG_SET.has(tag);
}

export function normalizeStaffTags(values: unknown, extra: string[] = []): string[] {
    if (!Array.isArray(values)) return [];
    const custom = new Set(extra.map((tag) => tag.trim().toUpperCase().replace(/\s+/g, "_")).filter(Boolean));
    const seen = new Set<string>();
    let lastIdentity: IdentityTag | null = null;
    const out: string[] = [];
    const own: string[] = [];
    for (const raw of values) {
        const tag = String(raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
        if (!tag || seen.has(tag)) continue;
        if (!STAFF_TAG_SET.has(tag) && !custom.has(tag)) continue;
        seen.add(tag);
        if (IDENTITY_TAG_SET.has(tag)) {
            lastIdentity = tag as IdentityTag;
            continue;
        }
        if (STAFF_TAG_SET.has(tag)) out.push(tag);
        else own.push(tag);
    }
    if (lastIdentity) out.push(lastIdentity);
    return [...STAFF_TAGS.filter((tag) => out.includes(tag)), ...own];
}

/**
 * Tone classes for the tag chip - keeps the colours in one place so
 * lists, the picker, and the staff-profile screen all render
 * consistently. Mid-saturation pastels so a row with 3 tags doesn't
 * compete with the staff member's name. Dark-mode tones are tuned
 * down a notch so chips don't glow on pure black.
 */
export const STAFF_TAG_TONE: Record<StaffTag, string> = {
    FEMALE:
        "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
    MALE:
        "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-300",
    NONBINARY:
        "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/50 dark:text-fuchsia-300",
    KITCHEN:
        "bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-300",
    SERVICE:
        "bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300",
    FRONT_OFFICE:
        "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300",
    BACK_OFFICE:
        "bg-zinc-200 text-zinc-800 dark:bg-zinc-800/70 dark:text-zinc-200",
    PURCHASES:
        "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
    CONTROL:
        "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
    ADMINISTRATION:
        "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300",
    MANAGEMENT:
        "bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300",
    HOUSEKEEPING:
        "bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300",
    MARKETING:
        "bg-pink-100 text-pink-800 dark:bg-pink-950/50 dark:text-pink-300",
};

/**
 * Translation key for a tag's display label. Translations live in
 * ``public/locales/{en,fr,ar}.json`` under the ``staff.tags.*``
 * namespace so RTL Arabic gets a proper localised label.
 */
export function staffTagI18nKey(tag: StaffTag | string): string {
    return `staff.tags.${tag}`;
}
