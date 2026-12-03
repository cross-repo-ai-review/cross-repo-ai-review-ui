import {
  AnalyticsIcon,
  CostIcon,
  ProviderIcon,
  RepoIcon,
  ReviewIcon,
  ScanIcon,
  UsesIcon,
} from '../../components/icons';
import { ComingSoonCard, OverviewCard, type Stat } from './overview-card';
import {
  useAnalyticsCounts,
  useProviderCounts,
  useRepoCounts,
  useReviewCounts,
  useScanCounts,
  useUsesCounts,
} from './use-overview';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (iso: string | null) => (iso === null ? undefined : iso.slice(0, 10));

/** A summary of every screen in the menu, each a link to it. Settings and the Audit Log are left out. */
export function OverviewPage() {
  const repos = useRepoCounts();
  const scans = useScanCounts();
  const reviews = useReviewCounts();
  const analytics = useAnalyticsCounts();
  const uses = useUsesCounts();
  const providers = useProviderCounts();

  const r = repos.data;
  const repoStats: Stat[] | undefined = r && [
    { label: 'Registered', value: r.registered },
    { label: 'Enabled', value: r.enabled, tone: 'success' },
    { label: 'Disabled', value: r.disabled, tone: r.disabled > 0 ? 'warning' : 'normal' },
    { label: 'Deleted', value: r.deleted },
  ];
  const repoNote =
    r &&
    [
      `Brains: ${r.fresh} fresh, ${r.stale} stale, ${r.updating} updating, ${r.unscanned} not scanned yet.`,
      r.partial ? 'Figures cover the first 200 repos.' : '',
    ]
      .filter(Boolean)
      .join(' ');

  const s = scans.data;
  const scanStats: Stat[] | undefined = s && [
    { label: 'Queued', value: s.queued },
    { label: 'Running', value: s.running },
    { label: 'Succeeded', value: s.succeeded, tone: 'success' },
    { label: 'Dead', value: s.dead, tone: s.dead > 0 ? 'danger' : 'normal' },
  ];

  const v = reviews.data;
  const reviewStats: Stat[] | undefined = v && [
    { label: 'Reviews', value: v.total },
    { label: 'Breaks now', value: v.breaksNow, tone: v.breaksNow > 0 ? 'danger' : 'normal' },
    { label: 'At risk', value: v.atRisk, tone: v.atRisk > 0 ? 'warning' : 'normal' },
    { label: 'Failed', value: v.failed, tone: v.failed > 0 ? 'danger' : 'normal' },
  ];

  const a = analytics.data;
  const analyticsStats: Stat[] | undefined = a && [
    { label: 'Caught', value: a.caught },
    { label: 'Open', value: a.open },
    { label: 'Fixed', value: a.fixed, tone: 'success' },
    { label: 'Overridden', value: a.overridden, tone: a.overridden > 0 ? 'warning' : 'normal' },
  ];

  const u = uses.data;
  const usesStats: Stat[] | undefined = u && [
    { label: 'Contracts tracked', value: u.contracts },
    { label: 'Repos in the index', value: u.repos },
  ];

  const p = providers.data;
  const providerStats: Stat[] | undefined = p && [
    { label: 'Providers', value: p.total },
    { label: 'Enabled', value: p.enabled, tone: 'success' },
    { label: 'Local', value: p.local },
    { label: 'External', value: p.external, tone: p.external > 0 ? 'warning' : 'normal' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Overview</h1>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <OverviewCard
          to="/repos"
          title="Repos"
          icon={<RepoIcon />}
          query={repos}
          stats={repoStats}
          note={repoNote}
        />
        <OverviewCard
          to="/scans"
          title="Scans"
          icon={<ScanIcon />}
          query={scans}
          stats={scanStats}
          note={s && plural(s.total, 'scan') + ' in total.'}
        />
        <OverviewCard
          to="/reviews"
          title="Reviews"
          icon={<ReviewIcon />}
          query={reviews}
          stats={reviewStats}
        />
        <OverviewCard
          to="/analytics"
          title="Analytics"
          icon={<AnalyticsIcon />}
          query={analytics}
          stats={analyticsStats}
          note={a && day(a.dataAsOf) !== undefined ? `Data as of ${day(a.dataAsOf)}.` : undefined}
        />
        <OverviewCard
          to="/uses"
          title="Who Uses This"
          icon={<UsesIcon />}
          query={uses}
          stats={usesStats}
        />
        <OverviewCard
          to="/providers"
          title="AI Providers"
          icon={<ProviderIcon />}
          query={providers}
          stats={providerStats}
        />
        <ComingSoonCard title="Cost Estimator" icon={<CostIcon />}>
          Estimate what reviews cost, per repo and per model.
        </ComingSoonCard>
      </div>
    </div>
  );
}
