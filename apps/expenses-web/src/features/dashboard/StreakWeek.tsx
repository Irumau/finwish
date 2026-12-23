import type { Streak } from "@finwish/shared-types";
import { FlameIcon } from "@finwish/ui";
import { today, weekDays } from "../records/dates";

const LETTERS = ["L", "M", "X", "J", "V", "S", "D"];
const NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

/** "12 días", al lado del saludo. Sin racha no aparece: el texto de la semana invita a empezarla. */
export function StreakBadge({ days }: { days: number }) {
  if (days === 0) return null;
  return (
    <p className="flex h-[42px] -rotate-3 items-center gap-1.5 rounded-full border-pop border-[#1b1033] bg-brand-pink px-3 font-display font-extrabold text-on-pink shadow-[3px_3px_0_#1b1033]">
      <FlameIcon size={19} />
      <span className="sr-only">Racha de </span>
      {days} {days === 1 ? "día" : "días"}
    </p>
  );
}

/** Lunes a domingo: rosa = ese día anotaste algo; punteado = hoy, todavía sin anotar. */
export function StreakWeek({ streak }: { streak: Streak | undefined }) {
  const logged = new Set(streak?.recentDays);
  const now = today();
  const loggedToday = logged.has(now);

  return (
    <div className="flex flex-col gap-2">
      <ul className="grid grid-cols-7 gap-1.5" aria-label="Tu semana">
        {weekDays().map((day, i) => {
          const done = logged.has(day);
          const box = done
            ? "border-[#1b1033] bg-brand-pink"
            : day === now
              ? "border-dashed border-[color:var(--color-ring-saved)]"
              : "border-band-accent bg-band-accent";
          return (
            <li key={day} className={`flex flex-col items-center gap-0.5 text-[11px] font-bold ${day === now ? "text-white" : "text-band-text"}`}>
              <span aria-hidden="true" className={`h-[22px] w-full rounded-lg border-pop ${box}`} />
              <span aria-hidden="true">{LETTERS[i]}</span>
              <span className="sr-only">
                {NAMES[i]}: {done ? "anotado" : day > now ? "todavía no llegó" : "sin anotar"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="min-h-[1.25rem] text-center text-[13px] font-semibold text-band-text">
        {!streak
          ? ""
          : loggedToday
            ? "¡Hoy ya sumaste a tu racha!"
            : streak.current > 0
              ? "Anotá algo hoy para seguir la racha."
              : "Anotá algo hoy y empezá una racha."}
      </p>
    </div>
  );
}
