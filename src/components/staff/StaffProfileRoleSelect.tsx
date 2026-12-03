import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { roleDisplayName } from "@/lib/roleDisplayName";
import { PROFILE_ROLE_CODES } from "@/lib/staffRoleDepartment";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type CustomStaffRoleOption = { id: string; name: string };

function fold(value: string) {
  return value.trim().toLowerCase();
}

export function StaffProfileRoleSelect({
  value,
  onChange,
  customRoles = [],
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  customRoles?: CustomStaffRoleOption[];
  className?: string;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const builtIn = useMemo(
    () =>
      PROFILE_ROLE_CODES.map((code) => ({
        value: code,
        label: roleDisplayName(code, t),
      })),
    [t],
  );

  const custom = useMemo(
    () =>
      customRoles
        .map((row) => ({ value: row.name, label: row.name, id: row.id }))
        .filter((row) => row.value.trim()),
    [customRoles],
  );

  const selectedLabel = useMemo(() => {
    const built = builtIn.find((row) => row.value === value);
    if (built) return built.label;
    const fromCustom = custom.find((row) => fold(row.value) === fold(value));
    if (fromCustom) return fromCustom.label;
    return value || t("staff.profile.search_role");
  }, [builtIn, custom, t, value]);

  const q = fold(query);
  const filteredBuiltIn = q
    ? builtIn.filter((row) => fold(row.label).includes(q) || fold(row.value).includes(q))
    : builtIn;
  const filteredCustom = q
    ? custom.filter((row) => fold(row.label).includes(q))
    : custom;

  const exactMatch =
    builtIn.some((row) => fold(row.label) === q || fold(row.value) === q) ||
    custom.some((row) => fold(row.label) === q) ||
    fold(value) === q;
  const createName = query.trim();
  const showCreate = Boolean(createName) && !exactMatch;

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "h-9 w-full justify-between rounded-lg border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-800",
            className,
          )}
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="z-[4000] w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t("staff.profile.search_role")}
          />
          <CommandList>
            <CommandEmpty>{t("staff.profile.no_role_found")}</CommandEmpty>
            {filteredBuiltIn.length > 0 ? (
              <CommandGroup>
                {filteredBuiltIn.map((row) => (
                  <CommandItem key={row.value} value={row.value} onSelect={() => pick(row.value)}>
                    <Check className={cn("mr-2 h-3.5 w-3.5", value === row.value ? "opacity-100" : "opacity-0")} />
                    {row.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {filteredCustom.length > 0 ? (
              <CommandGroup heading={t("staff.profile.custom_roles")}>
                {filteredCustom.map((row) => (
                  <CommandItem key={row.id} value={row.value} onSelect={() => pick(row.value)}>
                    <Check
                      className={cn("mr-2 h-3.5 w-3.5", fold(value) === fold(row.value) ? "opacity-100" : "opacity-0")}
                    />
                    {row.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {showCreate ? (
              <CommandGroup>
                <CommandItem value={`create:${createName}`} onSelect={() => pick(createName)}>
                  <Plus className="mr-2 h-3.5 w-3.5" />
                  {t("staff.profile.create_role", { name: createName })}
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
