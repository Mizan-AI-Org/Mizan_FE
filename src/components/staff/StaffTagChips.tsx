import React from "react";
import { Check } from "lucide-react";
import {
    DEPARTMENT_TAGS,
    IDENTITY_TAG_SET,
    IDENTITY_TAGS,
    STAFF_TAGS,
    STAFF_TAG_TONE,
    type StaffTag,
    isCanonicalStaffTag,
    normalizeStaffTags,
    staffTagI18nKey,
} from "@/lib/staff-tags";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * Read-only horizontal list of staff tags (gender + departments).
 * Renders nothing when the list is empty unless ``placeholder`` is set.
 */
export function StaffTagChips({
    tags,
    size = "sm",
    placeholder = null,
    max,
    className,
}: {
    tags: readonly string[] | null | undefined;
    size?: "xs" | "sm";
    placeholder?: React.ReactNode;
    max?: number;
    className?: string;
}) {
    const { t } = useLanguage();
    const normalised = normalizeStaffTags(tags ?? []);

    if (!normalised.length) {
        return placeholder ? <>{placeholder}</> : null;
    }

    const visible = max != null ? normalised.slice(0, max) : normalised;
    const hidden = max != null ? normalised.slice(max) : [];

    const chipBase =
        size === "xs"
            ? "rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
            : "rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide";

    return (
        <div className={cn("flex flex-wrap items-center gap-1", className)}>
            {visible.map((tag) => (
                <span
                    key={tag}
                    title={t(staffTagI18nKey(tag))}
                    className={cn(chipBase, STAFF_TAG_TONE[tag as StaffTag])}
                >
                    {t(staffTagI18nKey(tag))}
                </span>
            ))}
            {hidden.length ? (
                <span
                    title={hidden
                        .map((h) => t(staffTagI18nKey(h)))
                        .join(", ")}
                    className={cn(
                        chipBase,
                        "bg-slate-100 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300",
                    )}
                >
                    +{hidden.length}
                </span>
            ) : null}
        </div>
    );
}

function TagChipButton({
    tag,
    active,
    disabled,
    onToggle,
}: {
    tag: StaffTag;
    active: boolean;
    disabled: boolean;
    onToggle: (tag: StaffTag) => void;
}) {
    const { t } = useLanguage();
    return (
        <button
            key={tag}
            type="button"
            onClick={() => onToggle(tag)}
            disabled={disabled}
            aria-pressed={active}
            className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-ring",
                active
                    ? cn(
                          STAFF_TAG_TONE[tag],
                          "border-transparent ring-1 ring-current/30",
                      )
                    : "border-border bg-background text-foreground hover:bg-muted/60",
                disabled && "opacity-50 cursor-not-allowed",
            )}
        >
            {active ? (
                <Check className="h-3 w-3" aria-hidden />
            ) : null}
            {t(staffTagI18nKey(tag))}
        </button>
    );
}

/**
 * Editable tag picker. Identity (gender) is single-select; departments are
 * multi-select. Canonical order is preserved so toggling does not reshuffle chips.
 */
export function StaffTagSelector({
    value,
    onChange,
    disabled = false,
    className,
    showHelp = true,
    compact = false,
}: {
    value: readonly string[] | null | undefined;
    onChange: (tags: StaffTag[]) => void;
    disabled?: boolean;
    className?: string;
    showHelp?: boolean;
    compact?: boolean;
}) {
    const { t } = useLanguage();
    const selected = new Set(normalizeStaffTags(value ?? []));

    const toggle = (tag: StaffTag) => {
        if (disabled) return;
        const next = new Set(selected);
        if (next.has(tag)) {
            next.delete(tag);
        } else {
            if (IDENTITY_TAG_SET.has(tag)) {
                for (const identity of IDENTITY_TAGS) next.delete(identity);
            }
            next.add(tag);
        }
        onChange(STAFF_TAGS.filter((item) => next.has(item)));
    };

    return (
        <div className={cn(compact ? className : cn("space-y-3", className))}>
            <div className={compact ? "space-y-1.5" : "space-y-2"}>
                {!compact ? (
                    <div>
                        <p className="text-sm font-medium">{t("staff.tags.identity_title")}</p>
                        {showHelp ? (
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {t("staff.tags.identity_help")}
                            </p>
                        ) : null}
                    </div>
                ) : (
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {t("staff.tags.identity_title")}
                    </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                    {IDENTITY_TAGS.map((tag) => (
                        <TagChipButton
                            key={tag}
                            tag={tag}
                            active={selected.has(tag)}
                            disabled={disabled}
                            onToggle={toggle}
                        />
                    ))}
                </div>
            </div>
            <div className={compact ? "space-y-1.5" : "space-y-2"}>
                {!compact ? (
                    <div>
                        <p className="text-sm font-medium">{t("staff.tags.section_title")}</p>
                        {showHelp ? (
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {t("staff.tags.section_help")}
                            </p>
                        ) : null}
                    </div>
                ) : (
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {t("staff.tags.section_title")}
                    </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                    {DEPARTMENT_TAGS.map((tag) => (
                        <TagChipButton
                            key={tag}
                            tag={tag}
                            active={selected.has(tag)}
                            disabled={disabled}
                            onToggle={toggle}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

export { isCanonicalStaffTag, normalizeStaffTags };
