import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type Scan = components['schemas']['ScanJob'];
export type ScanStatus = Scan['status'];
type ScansPage = components['schemas']['ScansPage'];
export type ScanSort = NonNullable<
  NonNullable<paths['/api/v1/scans']['get']['parameters']['query']>['sort']
>;

export const SCANS_KEY = ['scans'] as const;

/** How often a screen asks again while a scan is waiting or running, so the result appears by itself. */
export const SCAN_POLL_MS = 3_000;

/** A scan that has not finished: it waits in the queue or a worker is running it. */
export const isActive = (scan: Pick<Scan, 'status'>) =>
  scan.status === 'queued' || scan.status === 'running';

/**
 * When something that was running has finished, what depends on it (the repos, their brain state
 * and versions) is read again, once.
 */
export function useRefreshWhenFinished(active: boolean) {
  const queryClient = useQueryClient();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !active) {
      void queryClient.invalidateQueries({ queryKey: ['repos'] });
      void queryClient.invalidateQueries({ queryKey: ['repo'] });
    }
    was.current = active;
  }, [active, queryClient]);
}

export interface ScansParams {
  limit: number;
  sort: ScanSort;
  order: 'asc' | 'desc';
  q?: string;
  status?: ScanStatus;
  repoId?: string;
  cursor?: string;
}

/** One page of the scans, searched, filtered, sorted and cut by the hub. */
export function useScans(params: ScansParams) {
  const query = useQuery({
    queryKey: [...SCANS_KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    // Asks again every few seconds while a scan on the page is waiting or running, and stops when none is.
    refetchInterval: (q) => (q.state.data?.items.some(isActive) === true ? SCAN_POLL_MS : false),
    queryFn: async (): Promise<ScansPage> => {
      const { data, error } = await api.GET('/api/v1/scans', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
  useRefreshWhenFinished(query.data?.items.some(isActive) === true);
  return query;
}

export type RetryOutcome =
  { ok: true; queued: boolean } | { ok: false; code: string; message: string };

/**
 * Runs a finished or failed scan again: the same commit, with `force`. The scans and the repos
 * are read again after, because the state of both changes.
 */
export function useRetryScan() {
  const queryClient = useQueryClient();
  return async (scan: Scan): Promise<RetryOutcome> => {
    const { data, error } = await api.POST('/api/v1/repos/{repoId}/scans', {
      params: { path: { repoId: scan.repoId } },
      body: { sha: scan.sha, type: scan.type, force: true },
    });
    if (data === undefined) return { ok: false, ...hubError(error) };
    await queryClient.invalidateQueries({ queryKey: SCANS_KEY });
    await queryClient.invalidateQueries({ queryKey: ['repos'] });
    await queryClient.invalidateQueries({ queryKey: ['repo'] });
    return { ok: true, queued: data.accepted };
  };
}

/** What a scan's state means, in words (never colour alone). */
export function scanStatus(status: ScanStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'running':
      return 'Running';
    case 'succeeded':
      return 'Succeeded';
    case 'dead':
      return 'Failed, needs attention';
  }
}
