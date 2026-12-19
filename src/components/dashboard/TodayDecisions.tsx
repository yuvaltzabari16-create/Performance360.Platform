import Link from "next/link";
import { Avatar, Button, cx } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";
import type { Decision, DecisionKind, Reason } from "@/lib/decision";
import { lightenToday, remindCheckIn, sendDecisionNote, undoLightenToday } from "@/app/(app)/dashboard/actions";

export interface DecisionRow {
  athleteId: string;
  name: string;
  /** The athlete's login, when they have one: messages go there. */
  userId: string | null;
  decision: Decision;
  /** The coach already made today lighter for this athlete. */
  lightened?: boolean;
}

const dot: Record<DecisionKind, string> = { talk: "bg-red-500", adjust: "bg-amber-500", go: "bg-brand-500", unknown: "bg-slate-400" };
const chip: Record<DecisionKind, string> = {
  talk: "bg-red-100/70 text-red-800 ring-red-200/70",
  adjust: "bg-amber-100/70 text-amber-900 ring-amber-200/70",
  go: "bg-brand-100/70 text-brand-800 ring-brand-200/70",
  unknown: "bg-slate-100/80 text-ink-soft ring-slate-200/70",
};

export function reasonText(r: Reason, td: Dictionary["dashboard"]["decisions"]): string {
  const tr = td.reasons;
  switch (r.code) {
    case "pain": return r.note ? tr.painWith.replace("{note}", r.note) : tr.pain;
    case "drop": return tr.drop.replace("{index}", String(r.index)).replace("{usual}", String(r.usual));
    case "sleep_short": return tr.sleep_short.replace("{hours}", String(r.hours));
    case "sleep_poor": case "fatigue_high": case "soreness_high": case "stress_high": return tr[r.code].replace("{value}", String(r.value));
    case "load_high": return tr.load_high.replace("{ratio}", String(r.ratio));
    case "injury": return tr.injury;
    case "no_checkin": return tr.no_checkin;
  }
}

function Faces({ rows }: { rows: DecisionRow[] }) {
  return (
    <span className="flex -space-x-2" aria-hidden>
      {rows.slice(0, 6).map((r) => <Avatar key={r.athleteId} name={r.name} size="sm" />)}
    </span>
  );
}

/** "Make today lighter" for one athlete, or, once it's done, the state and an undo. Used on the dashboard and the athlete page. */
export function LightenControl({ athleteId, lightened, primary = false, back, td }: { athleteId: string; lightened: boolean; primary?: boolean; back?: "athlete"; td: Dictionary["dashboard"]["decisions"] }) {
  if (lightened) {
    return (
      <span className="inline-flex items-center gap-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-100/70 px-2.5 py-1 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-200/70"><Icon name="check" className="size-3.5" />{td.lightened}</span>
        <form action={undoLightenToday}>
          <input type="hidden" name="athlete" value={athleteId} />
          {back && <input type="hidden" name="back" value={back} />}
          <button className="rounded-lg px-2 py-1 text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline">{td.undo}</button>
        </form>
      </span>
    );
  }
  return (
    <form action={lightenToday}>
      <input type="hidden" name="athlete" value={athleteId} />
      {back && <input type="hidden" name="back" value={back} />}
      <Button variant={primary ? "primary" : "secondary"} className="px-3 py-1.5 text-sm">{td.lighten}</Button>
    </form>
  );
}

function CallRow({ row, td }: { row: DecisionRow; td: Dictionary["dashboard"]["decisions"] }) {
  const { decision: d } = row;
  const shown = d.reasons.filter((r) => r.code !== "no_checkin" || d.reasons.length === 1);
  return (
    <li className="row-hover flex flex-col gap-3 rounded-2xl px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar name={row.name} />
        <div className="min-w-0">
          <Link href={`/athletes/${row.athleteId}`} className="font-semibold text-ink hover:text-brand-700"><bdi>{row.name}</bdi></Link>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {shown.map((r, i) => (
              <li key={i} className={cx("rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", r.code === "pain" || r.code === "drop" ? chip.talk : r.code === "injury" ? chip.unknown : chip.adjust)}>
                <bdi>{reasonText(r, td)}</bdi>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 ps-12 sm:ps-0">
        <LightenControl athleteId={row.athleteId} lightened={!!row.lightened} primary={d.kind === "adjust"} td={td} />
        {row.userId && d.kind === "talk" && (
          <form action={sendDecisionNote}>
            <input type="hidden" name="to" value={row.userId} />
            <input type="hidden" name="kind" value="talk" />
            <Button variant="secondary" className="px-3 py-1.5 text-sm">{td.sendTalk}</Button>
          </form>
        )}
        {row.userId && (
          <Link href={`/messages?with=${row.userId}`} aria-label={`${td.message}: ${row.name}`} className="press grid size-9 place-items-center rounded-xl text-brand-700 hover:bg-brand-50">
            <Icon name="chat" className="size-[18px]" />
          </Link>
        )}
      </div>
    </li>
  );
}

/**
 * The coach's home: one call per athlete for today, the people who need a decision first.
 * Everything here is counted from rows the coach can read; the reasons are the facts, not a verdict.
 */
export function TodayDecisions({ rows, checkedIn, t }: { rows: DecisionRow[]; checkedIn: number; t: Dictionary }) {
  const td = t.dashboard.decisions;
  const by = (k: DecisionKind) => rows.filter((r) => r.decision.kind === k);
  const talk = by("talk").sort((a, b) => b.decision.reasons.length - a.decision.reasons.length);
  const adjust = by("adjust").sort((a, b) => b.decision.reasons.length - a.decision.reasons.length);
  const unknown = by("unknown");
  const go = by("go");
  const counts: [DecisionKind, number][] = [["talk", talk.length], ["adjust", adjust.length], ["go", go.length], ["unknown", unknown.length]];
  const reachable = unknown.filter((r) => r.userId);

  return (
    <section aria-labelledby="today-calls-title" data-testid="today-calls" className="rise rounded-[22px] bg-surface/90 shadow-[var(--shadow-card)] ring-1 ring-line/60">
      <header className="px-6 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="today-calls-title" className="text-xl font-bold tracking-tight text-ink">{td.title}</h2>
          <span className="num text-sm text-muted">{td.ofTeam.replace("{done}", String(checkedIn)).replace("{all}", String(rows.length))}</span>
        </div>
        <p className="mt-1 max-w-prose text-sm text-muted">{td.sub}</p>
        {rows.length > 0 && (
          <>
            <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-line/60" role="presentation">
              {counts.filter(([, n]) => n > 0).map(([k, n]) => (
                <span key={k} className={cx("grow-bar h-full first:rounded-s-full last:rounded-e-full", dot[k])} style={{ width: `${(n / rows.length) * 100}%` }} />
              ))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {counts.map(([k, n]) => (
                <li key={k} className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset", chip[k], n === 0 && "opacity-60")}>
                  <span className={cx("size-2 rounded-full", dot[k])} aria-hidden />
                  {t.dashboard.decisions.kinds[k]}
                  <span className="num font-bold">{n}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </header>

      <div className="space-y-5 p-3 pt-4 sm:p-4">
        {talk.length + adjust.length === 0 ? (
          <p className="flex items-center gap-2 px-3 py-2 text-sm text-brand-800"><Icon name="check" className="size-4" />{td.allClear}</p>
        ) : (
          ([["talk", talk], ["adjust", adjust]] as const).filter(([, list]) => list.length > 0).map(([k, list]) => (
            <div key={k}>
              <h3 className="flex items-center gap-2 px-3 text-sm font-semibold text-ink-soft">
                <span className={cx("size-2 rounded-full", dot[k])} aria-hidden />{td.kinds[k]}<span className="num text-muted">{list.length}</span>
              </h3>
              <ul className="mt-1">{list.map((r) => <CallRow key={r.athleteId} row={r} td={td} />)}</ul>
            </div>
          ))
        )}

        {unknown.length > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl bg-canvas/70 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <details className="group min-w-0">
              <summary className="flex cursor-pointer list-none items-center gap-3 text-sm font-medium text-ink-soft">
                <Faces rows={unknown} />
                <span>{td.kinds.unknown} <span className="num">({unknown.length})</span></span>
                <Icon name="chevronDown" className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 ps-1 text-sm">
                {unknown.map((r) => <li key={r.athleteId}><Link className="hover:text-brand-700" href={`/athletes/${r.athleteId}`}><bdi>{r.name}</bdi></Link></li>)}
              </ul>
            </details>
            {reachable.length > 0 && (
              <form action={remindCheckIn} className="shrink-0">
                {reachable.map((r) => <input key={r.athleteId} type="hidden" name="to" value={r.userId!} />)}
                <Button variant="ghost" className="px-3 py-1.5 text-sm"><Icon name="bell" className="size-4" />{td.remindAll.replace("{n}", String(reachable.length))}</Button>
              </form>
            )}
          </div>
        )}

        {go.length > 0 && (
          <details className="group rounded-2xl px-3 py-2">
            <summary className="flex cursor-pointer list-none items-center gap-3 text-sm font-medium text-ink-soft">
              <Faces rows={go} />
              <span>{td.kinds.go} <span className="num">({go.length})</span></span>
              <Icon name="chevronDown" className="size-4 transition-transform group-open:rotate-180" />
            </summary>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 ps-1 text-sm">
              {go.map((r) => (
                <li key={r.athleteId}>
                  <Link className="hover:text-brand-700" href={`/athletes/${r.athleteId}`}><bdi>{r.name}</bdi></Link>
                  {r.decision.index != null && <span className="num ms-1 text-xs text-muted">{Math.round(r.decision.index * 10) / 10}</span>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
