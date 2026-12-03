import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';

// One small read per card. The lists of the hub all answer with a `total`, so a count is a request
// for one item, and a card that fails says so without blanking the others.
export const OVERVIEW_KEY = ['overview'] as const;
const PAGE = 200;

const fail = (error: unknown): never => {
  throw new Error(hubError(error).message);
};

function useCard<T>(name: string, read: () => Promise<T>) {
  return useQuery({ queryKey: [...OVERVIEW_KEY, name], retry: false, queryFn: read });
}

export interface RepoCounts {
  registered: number;
  enabled: number;
  disabled: number;
  deleted: number;
  /** Brain state of the registered repos. */
  fresh: number;
  stale: number;
  updating: number;
  unscanned: number;
  /** The registered repos are more than one page, so the figures cover the first page only. */
  partial: boolean;
}

export const useRepoCounts = () =>
  useCard('repos', async (): Promise<RepoCounts> => {
    const live = await api.GET('/api/v1/repos', {
      params: { query: { limit: PAGE, sort: 'repoId', order: 'asc', deleted: 'false' } },
    });
    const gone = await api.GET('/api/v1/repos', {
      params: { query: { limit: 1, sort: 'repoId', order: 'asc', deleted: 'true' } },
    });
    if (live.data === undefined) return fail(live.error);
    if (gone.data === undefined) return fail(gone.error);
    const items = live.data.items;
    const state = (s: string) => items.filter((r) => r.brain.state === s).length;
    return {
      registered: live.data.total,
      enabled: items.filter((r) => r.enabled).length,
      disabled: items.filter((r) => !r.enabled).length,
      deleted: gone.data.total,
      fresh: state('fresh'),
      stale: state('stale'),
      updating: state('updating'),
      unscanned: state('unscanned'),
      partial: live.data.total > items.length,
    };
  });

export interface ScanCounts {
  total: number;
  queued: number;
  running: number;
  succeeded: number;
  dead: number;
}

export const useScanCounts = () =>
  useCard('scans', async (): Promise<ScanCounts> => {
    const count = async (status: 'queued' | 'running' | 'succeeded' | 'dead') => {
      const { data, error } = await api.GET('/api/v1/scans', {
        params: { query: { limit: 1, status } },
      });
      return data === undefined ? fail(error) : data.total;
    };
    const [queued, running, succeeded, dead] = await Promise.all([
      count('queued'),
      count('running'),
      count('succeeded'),
      count('dead'),
    ]);
    return { total: queued + running + succeeded + dead, queued, running, succeeded, dead };
  });

export interface ReviewCounts {
  total: number;
  breaksNow: number;
  atRisk: number;
  failed: number;
}

export const useReviewCounts = () =>
  useCard('reviews', async (): Promise<ReviewCounts> => {
    const count = async (
      query: { verdict: 'breaks-now' | 'at-risk' } | { status: 'failed' } | object,
    ) => {
      const { data, error } = await api.GET('/api/v1/reviews', {
        params: { query: { limit: 1, ...query } },
      });
      return data === undefined ? fail(error) : data.total;
    };
    const [total, breaksNow, atRisk, failed] = await Promise.all([
      count({}),
      count({ verdict: 'breaks-now' }),
      count({ verdict: 'at-risk' }),
      count({ status: 'failed' }),
    ]);
    return { total, breaksNow, atRisk, failed };
  });

export interface AnalyticsCounts {
  caught: number;
  open: number;
  fixed: number;
  overridden: number;
  dataAsOf: string | null;
}

export const useAnalyticsCounts = () =>
  useCard('analytics', async (): Promise<AnalyticsCounts> => {
    const { data, error } = await api.GET('/api/v1/analytics', { params: { query: {} } });
    if (data === undefined) return fail(error);
    return {
      caught: data.caught,
      open: data.byOutcome.open ?? 0,
      fixed: data.byOutcome.fixed ?? 0,
      overridden: data.byOutcome.overridden ?? 0,
      dataAsOf: data.dataAsOf,
    };
  });

export interface UsesCounts {
  contracts: number;
  repos: number;
}

export const useUsesCounts = () =>
  useCard('uses', async (): Promise<UsesCounts> => {
    const contracts = await api.GET('/api/v1/contracts', { params: { query: { limit: 1 } } });
    const repos = await api.GET('/api/v1/repos', {
      params: { query: { limit: 1, deleted: 'false' } },
    });
    if (contracts.data === undefined) return fail(contracts.error);
    if (repos.data === undefined) return fail(repos.error);
    return { contracts: contracts.data.total, repos: repos.data.total };
  });

export interface ProviderCounts {
  total: number;
  enabled: number;
  disabled: number;
  local: number;
  external: number;
}

export const useProviderCounts = () =>
  useCard('providers', async (): Promise<ProviderCounts> => {
    const { data, error } = await api.GET('/api/v1/providers', {
      params: { query: { limit: PAGE, sort: 'name', order: 'asc' } },
    });
    if (data === undefined) return fail(error);
    const items = data.items;
    return {
      total: data.total,
      enabled: items.filter((p) => p.enabled).length,
      disabled: items.filter((p) => !p.enabled).length,
      local: items.filter((p) => p.dataLocation === 'local').length,
      external: items.filter((p) => p.dataLocation === 'external').length,
    };
  });
