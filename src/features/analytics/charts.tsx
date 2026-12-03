import type { ReactNode } from 'react';
import { DataTable, type Column } from '../../components/data-table';
import { AlertIcon, CheckCircleIcon, InfoIcon } from '../../components/icons';
import type { AnalyticsReport } from './use-analytics';
import {
  CONFIDENCES,
  OUTCOMES,
  STAGES,
  confidenceShade,
  confidenceWords,
  outcomeHints,
  outcomeWords,
  percent,
  stageHints,
  stageWords,
} from './words';

type ByConfidence = AnalyticsReport['byConfidence'];

const count = (n: number) => n.toLocaleString('en-US');

/** A panel: a title, the chart, and the same numbers as a table, so the chart is never the only way to read them. */
export function Panel({
  id,
  title,
  note,
  children,
  numbers,
}: {
  id: string;
  title: string;
  note?: ReactNode;
  children: ReactNode;
  numbers: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-border p-4"
    >
      <div>
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {note !== undefined && <p className="text-sm text-fg-muted">{note}</p>}
      </div>
      {children}
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center underline">
          Show the numbers
        </summary>
        <div className="pt-2">{numbers}</div>
      </details>
    </section>
  );
}

/** What each step of the confidence shading means. Every chart that uses it is next to one. */
export function ConfidenceLegend({ totals }: { totals: ByConfidence }) {
  const present = CONFIDENCES.filter((c) => (totals[c] ?? 0) > 0);
  if (present.length === 0) return null;
  return (
    <ul aria-label="Confidence" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {present.map((c) => (
        <li key={c} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`inline-block size-3 rounded-sm ${confidenceShade[c]}`}
          />
          <span>
            {confidenceWords[c]} <span className="text-fg-muted">{count(totals[c] ?? 0)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Segments side by side with a 2 px gap, as wide as their counts. A segment says what it is on hover. */
function Segments({ by, label }: { by: ByConfidence; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex h-5 w-full gap-0.5">
      {CONFIDENCES.filter((c) => (by[c] ?? 0) > 0).map((c) => (
        <span
          key={c}
          title={`${confidenceWords[c]}: ${count(by[c] ?? 0)}`}
          style={{ flexGrow: by[c] ?? 0 }}
          className={`min-w-1 rounded-sm ${confidenceShade[c]}`}
        />
      ))}
    </div>
  );
}

export const confidenceSummary = (by: ByConfidence): string =>
  CONFIDENCES.filter((c) => (by[c] ?? 0) > 0)
    .map((c) => `${confidenceWords[c]} ${count(by[c] ?? 0)}`)
    .join(', ');

/** One bar for the whole report, split by confidence. */
export function ConfidenceBar({ report }: { report: AnalyticsReport }) {
  return (
    <div className="flex flex-col gap-2">
      <Segments
        by={report.byConfidence}
        label={`Caught by confidence: ${confidenceSummary(report.byConfidence)}`}
      />
      <ConfidenceLegend totals={report.byConfidence} />
    </div>
  );
}

const outcomeIcon = {
  open: <InfoIcon />,
  fixed: <CheckCircleIcon />,
  overridden: <AlertIcon />,
  dismissed: <InfoIcon />,
  merged_unresolved: <AlertIcon />,
  closed_unmerged: <InfoIcon />,
  unrecorded: <InfoIcon />,
} as const;

/** One labelled bar per outcome, so which is which never depends on a colour. */
export function OutcomeBars({ report }: { report: AnalyticsReport }) {
  const rows = OUTCOMES.filter((o) => (report.byOutcome[o] ?? 0) > 0);
  const max = Math.max(1, ...rows.map((o) => report.byOutcome[o] ?? 0));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((o) => {
        const n = report.byOutcome[o] ?? 0;
        return (
          <li key={o} data-outcome={o} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              {outcomeIcon[o]}
              <span className="font-medium">{outcomeWords[o]}</span>
              <span className="text-fg-muted">
                {count(n)}, {percent(n, report.caught)}
              </span>
            </div>
            <div
              title={outcomeHints[o]}
              style={{ width: `${String(Math.max(1, (n / max) * 100))}%` }}
              className="h-3 rounded-sm bg-accent"
            />
            <p className="text-sm text-fg-muted">{outcomeHints[o]}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** One stacked bar per estimated stage, as long as its share of the largest stage. */
export function StageBars({ report }: { report: AnalyticsReport }) {
  const rows = STAGES.map((s) => report.byStage.find((r) => r.stage === s)).filter(
    (r): r is AnalyticsReport['byStage'][number] => r !== undefined && r.total > 0,
  );
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {rows.map((r) => {
          const stage = r.stage as (typeof STAGES)[number];
          return (
            <li key={r.stage} data-stage={r.stage} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{stageWords[stage]}</span>
                <span className="text-fg-muted">{count(r.total)}</span>
              </div>
              <div style={{ width: `${String(Math.max(2, (r.total / max) * 100))}%` }}>
                <Segments
                  by={r.byConfidence}
                  label={`${stageWords[stage]}: ${confidenceSummary(r.byConfidence)}`}
                />
              </div>
              <p className="text-sm text-fg-muted">{stageHints[stage]}</p>
            </li>
          );
        })}
      </ul>
      <ConfidenceLegend totals={report.byConfidence} />
    </div>
  );
}

/** The most weeks drawn: a longer history is cut to the latest, and the note says so. */
export const MAX_WEEKS = 26;

const weekLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Weekly columns, stacked by confidence, drawn with flex so they follow the width. Hover or the table gives the numbers. */
export function TrendChart({ report }: { report: AnalyticsReport }) {
  const weeks = report.trend.slice(-MAX_WEEKS);
  const max = Math.max(1, ...weeks.map((w) => w.total));
  const summary = weeks
    .map((w) => `week of ${weekLabel(w.weekStart)}: ${count(w.total)}`)
    .join(', ');
  return (
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`Caught per week. ${summary}`}
        className="flex h-48 items-end gap-0.5 border-b border-border"
      >
        {weeks.map((w) => (
          <div
            key={w.weekStart}
            title={`Week of ${weekLabel(w.weekStart)}: ${count(w.total)} (${confidenceSummary(w.byConfidence)})`}
            style={{ height: `${String((w.total / max) * 100)}%` }}
            className="flex min-w-1 flex-1 flex-col-reverse gap-0.5"
          >
            {CONFIDENCES.filter((c) => (w.byConfidence[c] ?? 0) > 0).map((c) => (
              <span
                key={c}
                style={{ flexGrow: w.byConfidence[c] ?? 0 }}
                className={`rounded-t-sm ${confidenceShade[c]}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-sm text-fg-muted">
        <span>{weeks[0] === undefined ? '' : `Week of ${weekLabel(weeks[0].weekStart)}`}</span>
        <span>Most caught in a week: {count(max)}</span>
        <span>
          {weeks.at(-1) === undefined
            ? ''
            : `Week of ${weekLabel((weeks.at(-1) as { weekStart: string }).weekStart)}`}
        </span>
      </div>
      <ConfidenceLegend totals={report.byConfidence} />
    </div>
  );
}

/** The numbers behind a chart, as a table of its own. */
export function NumbersTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
}: {
  caption: string;
  columns: readonly Column<Row, never>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
}) {
  return <DataTable caption={caption} columns={columns} rows={rows} rowKey={rowKey} busy={false} />;
}

export { count };
