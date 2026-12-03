import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { isActive, SCAN_POLL_MS, useRefreshWhenFinished } from '../scans/use-scans';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type RepoDetail = components['schemas']['RepoDetail'];
export type Version = components['schemas']['BrainVersionSummary'];
type VersionsPage = components['schemas']['VersionsPage'];

/** One repo: where its brain stands, what was detected in it and its latest scans. */
export function useRepoDetail(repoId: string) {
  const query = useQuery({
    queryKey: ['repo', repoId],
    retry: false,
    // Asks again every few seconds while a scan of the repo is waiting or running, or its brain is being updated.
    refetchInterval: (q) =>
      q.state.data !== undefined && repoBusy(q.state.data) ? SCAN_POLL_MS : false,
    queryFn: async (): Promise<RepoDetail> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}', {
        params: { path: { repoId } },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
  useRefreshWhenFinished(query.data !== undefined && repoBusy(query.data));
  return query;
}

const repoBusy = (repo: RepoDetail) =>
  repo.recentScans.some(isActive) || repo.brain.state === 'updating';

/** One page of a repo's brain versions, newest first, cut by the hub. */
export function useVersions(repoId: string, params: { limit: number; cursor?: string }) {
  return useQuery({
    queryKey: ['repo', repoId, 'versions', params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<VersionsPage> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}/versions', {
        params: { path: { repoId }, query: params },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}
