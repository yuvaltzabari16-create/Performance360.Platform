import { Checkbox, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { Icon } from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";
import { submitReadiness } from "@/app/(app)/readiness/actions";
import { ScaleInput } from "./ScaleInput";

/**
 * The 20-second check-in on the athlete's home: the four questions that move the score, one tap each, and pain.
 * Sleep hours and notes are one click away. It posts to the same action as the full form on /readiness.
 */
export function QuickCheckIn({ today, streak, t }: { today: string; streak: number; t: Dictionary }) {
  const tr = t.readiness;
  const td = t.dashboard;
  return (
    <section aria-labelledby="quick-checkin-title" className="rise mb-6 rounded-[22px] bg-surface/90 p-5 shadow-[var(--shadow-card)] ring-1 ring-brand-200/70 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="quick-checkin-title" className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink">
            <span className="grid size-8 place-items-center rounded-xl bg-brand-500 text-on-brand"><Icon name="checkin" className="size-4" /></span>
            {td.quickCheckIn}
          </h2>
          <p className="mt-1 text-sm text-muted">{td.quickCheckInSub}</p>
        </div>
        {streak > 0 && <span className="num rounded-full bg-brand-100/70 px-2.5 py-1 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-200/70">{td.streak.replace("{n}", String(streak))}</span>}
      </div>
      <form action={submitReadiness} className="mt-5 space-y-4">
        <input type="hidden" name="entry_date" value={today} />
        <input type="hidden" name="back" value="/dashboard" />
        <ScaleInput compact name="sleep_quality" label={tr.sleepQuality} hint={tr.scaleGood} value={null} />
        <ScaleInput compact name="fatigue" label={tr.fatigue} hint={tr.scaleBad} value={null} />
        <ScaleInput compact name="soreness" label={tr.soreness} hint={tr.scaleBad} value={null} />
        <ScaleInput compact name="mood" label={tr.mood} hint={tr.scaleGood} value={null} />
        <Checkbox name="pain_reported" label={tr.pain} />
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-700">
            <Icon name="chevronDown" className="size-4 transition-transform group-open:rotate-180" />{td.quickMore}
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label={tr.sleepHours}><Input type="number" name="sleep_hours" min={0} max={24} step="0.5" className="max-w-32" /></Field>
            <Field label={tr.painNotes}><Input name="pain_notes" /></Field>
            <div className="sm:col-span-2"><Field label={t.common.notes}><Textarea name="notes" rows={2} /></Field></div>
          </div>
        </details>
        <SubmitButton pendingText={t.common.saving} className="w-full sm:w-auto">{tr.submit}</SubmitButton>
      </form>
    </section>
  );
}
