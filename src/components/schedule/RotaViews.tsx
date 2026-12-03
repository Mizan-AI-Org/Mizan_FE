import { addDays, format, startOfWeek } from "date-fns";
import { displayPersonName } from "@/lib/displayText";
import { useLanguage } from "@/hooks/use-language";
import { dateFnsLocale } from "@/lib/localeTag";
import type { Shift } from "@/types/schedule";

function weekDays(current: Date): Date[] {
  const start = startOfWeek(current, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

function names(shift: Shift): string {
  const people = shift.staff_members_details || [];
  if (people.length) return people.map((person) => displayPersonName(person.first_name)).filter(Boolean).join(", ");
  return "";
}

export function RotaWeekView({
  shifts,
  currentDate,
  onCreateShift,
}: {
  shifts: Shift[];
  currentDate: Date;
  onCreateShift?: () => void;
}) {
  const { t, language } = useLanguage();
  const locale = dateFnsLocale(language);
  const untitled = t("schedule.shift_column");
  const days = weekDays(currentDate);
  const titles = [...new Set(shifts.map((shift) => shift.title || shift.role || untitled))];
  return (
    <div className="overflow-auto">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 bg-card p-2 text-left">{untitled}</th>
            {days.map((day) => (
              <th key={format(day, "yyyy-MM-dd")} className="p-2 text-left font-medium">
                {format(day, "EEE", { locale })} {format(day, "d", { locale })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {titles.map((title) => (
            <tr key={title} className="border-t border-border/60">
              <td className="sticky left-0 bg-card p-2 font-medium">{title}</td>
              {days.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const cell = shifts.filter((shift) => shift.date === key && (shift.title || shift.role || untitled) === title);
                const label = cell.map((shift) => `${shift.start}–${shift.end} ${names(shift)}`.trim()).join(" · ");
                return (
                  <td key={key} className="p-1 align-top">
                    {cell.length ? (
                      <div className="rounded-md bg-indigo-600 px-2 py-1 text-xs text-white" title={label}>
                        {label}
                      </div>
                    ) : (
                      <button type="button" className="w-full rounded-md border border-dashed border-amber-400 px-2 py-2 text-left text-[11px] text-amber-700" onClick={onCreateShift}>
                        {t("schedule.needs_cover")}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
