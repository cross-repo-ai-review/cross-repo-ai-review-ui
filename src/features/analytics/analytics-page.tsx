import { Link, useSearchParams } from 'react-router';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import type { Column } from '../../components/data-table';
import { useQueryView } from '../../lib/use-query-view';
import { AnalyticsFilters } from './analytics-filters';
import {
  ConfidenceBar,
  MAX_WEEKS,
  NumbersTable,
  OutcomeBars,
  Panel,
  StageBars,
  TrendChart,
  confidenceSummary,
  count,
} from './charts';
import { useAnalytics, type AnalyticsQuery, type AnalyticsReport } from './use-analytics';
import {
  CONFIDENCES,
  KINDS,
  OUTCOMES,
  STAGES,
  confidenceWords,
  outcomeWords,
  percent,
  stageWords,
} from './words';

const FIELDS = ['from', 'to', 'repo', 'kind', 'confidence', 'stage', 'outcome'] as const;

/** The filters in the address. A value the hub would refuse is dropped, so a bad link shows the unfiltered report. */
function queryOf(params: URLSearchParams): AnalyticsQuery {
  const query: Record<string, string> = {};
  const oneOf = (list: readonly string[], v: string | null) => v !== null && list.includes(v);
  const from = params.get('from');
  const to = params.get('to');
  const repo = params.get('repo');
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (from !== null && day.test(from)) query['from'] = from;
  if (to !== null && day.test(to)) query['to'] = to;
  if (repo !== null && repo !== '') query['repo'] = repo;
  const kind = params.get('kind');
  if (oneOf(KINDS, kind)) query['kind'] = kind as string;
  const confidence = params.get('confidence');
  if (oneOf(CONFIDENCES, confidence)) query['confidence'] = confidence as string;
  const stage = params.get('stage');
  if (oneOf(STAGES, stage)) query['stage'] = stage as string;
  const outcome = params.get('outcome');
  if (oneOf(OUTCOMES, outcome)) query['outcome'] = outcome as string;
  return query as AnalyticsQuery;
}

const asOf = (iso: string) => new Date(iso).toLocaleString();

export function AnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const query = queryOf(params);
  const backwards = query.from !== undefined && query.to !== undefined && query.from > query.to;
  const result = useAnalytics(query, !backwards);
  const view = useQueryView(result);
  const report = result.data;
  const filtered = FIELDS.some((f) => query[f] !== undefined);

  const change = (name: keyof AnalyticsQuery, next: string) => {
    setParams(
      (previous) => {
        const copy = new URLSearchParams(previous);
        if (next === '') copy.delete(name);
        else copy.set(name, next);
        return copy;
      },
      { replace: true },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <p className="text-fg-muted">
          What the agent caught across your repos, and what became of it. The numbers come from a
          nightly rollup, so today's findings show tomorrow.
        </p>
        {report !== undefined && (
          <p className="text-sm text-fg-muted">
            {report.dataAsOf === null
              ? 'The nightly rollup has not run yet.'
              : `The numbers are as of ${asOf(report.dataAsOf)}.`}
          </p>
        )}
      </div>

      <AnalyticsFilters
        value={query}
        problem={backwards ? 'The first day must not be after the last day.' : undefined}
        onChange={change}
        onClear={() => {
          setParams({}, { replace: true });
        }}
      />

      {report === undefined && view.pending && !backwards && (
        <LoadingState label="Loading the analytics…" />
      )}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Analytics"
          message={view.failure.message}
          onRetry={() => void result.refetch()}
          busy={result.isFetching}
        />
      )}
      {report !== undefined && report.caught === 0 && (
        <EmptyState title={filtered ? 'No Findings Match These Filters' : 'Nothing Caught Yet'}>
          {filtered
            ? 'Change or clear the filters to see more.'
            : report.dataAsOf === null
              ? 'The nightly rollup has not run yet. It runs each night, and findings show here after that.'
              : 'No finding has been caught yet. When a review finds one, it shows here after the next nightly rollup.'}
        </EmptyState>
      )}
      {report !== undefined && report.caught > 0 && (
        <Report report={report} busy={result.isFetching} />
      )}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface-muted p-4">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="text-3xl font-semibold">{value}</dd>
      {note !== undefined && <dd className="text-sm text-fg-muted">{note}</dd>}
    </div>
  );
}

function Report({ report, busy }: { report: AnalyticsReport; busy: boolean }) {
  const outcome = (o: string) => report.byOutcome[o] ?? 0;
  const weeks = report.trend.length;

  const confidenceColumns: Column<string, never>[] = [
    {
      id: 'c',
      header: 'Confidence',
      render: (c) => confidenceWords[c as (typeof CONFIDENCES)[number]],
    },
    { id: 'n', header: 'Caught', render: (c) => count(report.byConfidence[c] ?? 0) },
    {
      id: 'p',
      header: 'Share',
      render: (c) => percent(report.byConfidence[c] ?? 0, report.caught),
    },
  ];
  const outcomeColumns: Column<string, never>[] = [
    { id: 'o', header: 'Outcome', render: (o) => outcomeWords[o as (typeof OUTCOMES)[number]] },
    { id: 'n', header: 'Caught', render: (o) => count(outcome(o)) },
    { id: 'p', header: 'Share', render: (o) => percent(outcome(o), report.caught) },
  ];
  const stageColumns: Column<AnalyticsReport['byStage'][number], never>[] = [
    { id: 's', header: 'Stage', render: (s) => stageWords[s.stage as (typeof STAGES)[number]] },
    { id: 'n', header: 'Caught', render: (s) => count(s.total) },
    { id: 'c', header: 'By Confidence', render: (s) => confidenceSummary(s.byConfidence) },
  ];
  const trendColumns: Column<AnalyticsReport['trend'][number], never>[] = [
    {
      id: 'w',
      header: 'Week Starting',
      render: (w) => new Date(w.weekStart).toLocaleDateString('en-US', { timeZone: 'UTC' }),
    },
    { id: 'n', header: 'Caught', render: (w) => count(w.total) },
    { id: 'c', header: 'By Confidence', render: (w) => confidenceSummary(w.byConfidence) },
  ];

  return (
    <div className="flex flex-col gap-6" aria-busy={busy}>
      <dl aria-label="Summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Caught" value={count(report.caught)} note="Each problem counted once" />
        <Tile
          label="Fixed Before Merge"
          value={count(outcome('fixed'))}
          note={`${percent(outcome('fixed'), report.caught)} of what was caught`}
        />
        <Tile
          label="Overridden"
          value={count(outcome('overridden'))}
          note="Let through with the label"
        />
        <Tile
          label="Merged Unresolved"
          value={count(outcome('merged_unresolved'))}
          note="Merged with the finding still open"
        />
      </dl>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          id="by-confidence"
          title="By Confidence"
          note="High means the review verified it and found a use in code. Possible means it is inferred."
          numbers={
            <NumbersTable
              caption="Caught by confidence"
              columns={confidenceColumns}
              rows={CONFIDENCES.filter((c) => (report.byConfidence[c] ?? 0) > 0)}
              rowKey={(c) => c}
            />
          }
        >
          <ConfidenceBar report={report} />
        </Panel>

        <Panel
          id="by-outcome"
          title="By Outcome"
          note="What became of each finding."
          numbers={
            <NumbersTable
              caption="Caught by outcome"
              columns={outcomeColumns}
              rows={OUTCOMES.filter((o) => outcome(o) > 0)}
              rowKey={(o) => o}
            />
          }
        >
          <OutcomeBars report={report} />
        </Panel>

        <Panel
          id="by-stage"
          title="By Estimated Stage"
          note="Where a break would show up first. An estimate from the kind of contract, not proof it would have got that far."
          numbers={
            <NumbersTable
              caption="Caught by estimated stage"
              columns={stageColumns}
              rows={report.byStage}
              rowKey={(s) => s.stage}
            />
          }
        >
          <StageBars report={report} />
        </Panel>

        <Panel
          id="trend"
          title="Trend"
          note={
            weeks > MAX_WEEKS
              ? `Caught per week, the latest ${String(MAX_WEEKS)} weeks. The numbers below have all of them.`
              : 'Caught per week, from Monday.'
          }
          numbers={
            <NumbersTable
              caption="Caught per week"
              columns={trendColumns}
              rows={report.trend}
              rowKey={(w) => w.weekStart}
            />
          }
        >
          <TrendChart report={report} />
        </Panel>
      </div>

      <RepoPanels report={report} />
    </div>
  );
}

function RepoPanels({ report }: { report: AnalyticsReport }) {
  const repoColumns: Column<AnalyticsReport['byRepo'][number], never>[] = [
    {
      id: 'repo',
      header: 'Repo',
      render: (r) => (
        <Link to={`/repos/${encodeURIComponent(r.repo)}`} className="underline">
          {r.repo}
        </Link>
      ),
    },
    { id: 'in', header: 'Caught In Its PRs', render: (r) => count(r.caughtIn) },
    { id: 'by', header: 'Caused as Provider', render: (r) => count(r.causedAsProvider) },
  ];
  const quality = <Row extends { posted: number; handled: number; rate: number }>(
    name: string,
    render: (row: Row) => React.ReactNode,
  ): Column<Row, never>[] => [
    { id: 'name', header: name, render },
    { id: 'posted', header: 'Posted', render: (r) => count(r.posted) },
    { id: 'handled', header: 'Overridden or Dismissed', render: (r) => count(r.handled) },
    { id: 'rate', header: 'Rate', render: (r) => `${String(Math.round(r.rate * 100))}%` },
  ];
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <section aria-labelledby="by-repo" className="flex flex-col gap-3">
        <h2 id="by-repo" className="text-lg font-semibold">
          By Repo
        </h2>
        <p className="text-sm text-fg-muted">
          Where findings were caught, and which repos' contracts they were about.
        </p>
        <NumbersTable
          caption="Caught by repo"
          columns={repoColumns}
          rows={report.byRepo}
          rowKey={(r) => r.repo}
        />
      </section>
      <section aria-labelledby="quality" className="flex flex-col gap-3">
        <h2 id="quality" className="text-lg font-semibold">
          Agent Quality
        </h2>
        <p className="text-sm text-fg-muted">
          How often a posted finding was overridden or dismissed. A high rate means people did not
          agree with it.
        </p>
        <NumbersTable
          caption="Agent quality by repo"
          columns={quality<AnalyticsReport['agentQuality']['byRepo'][number]>(
            'Repo',
            (r) => r.repo,
          )}
          rows={report.agentQuality.byRepo}
          rowKey={(r) => r.repo}
        />
        <NumbersTable
          caption="Agent quality by category"
          columns={quality<AnalyticsReport['agentQuality']['byCategory'][number]>(
            'Category',
            (r) => r.category,
          )}
          rows={report.agentQuality.byCategory}
          rowKey={(r) => r.category}
        />
      </section>
    </div>
  );
}
