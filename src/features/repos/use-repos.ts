import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type Repo = components['schemas']['RepoSummary'];
type ReposPage = components['schemas']['ReposPage'];

export const REPOS_KEY = ['repos'] as const;

export type RepoSort = NonNullable<
  NonNullable<paths['/api/v1/repos']['get']['parameters']['query']>['sort']
>;
export interface ReposParams {
  limit: number;
  sort: RepoSort;
  order: 'asc' | 'desc';
  q?: string;
  cursor?: string;
  /** The deleted repos that wait to be restored or removed, instead of the others. */
  deleted?: 'true';
}

/** One page of the repos, searched, sorted and cut by the hub; the previous page stays while the next loads. */
export function useRepos(params: ReposParams) {
  return useQuery({
    queryKey: [...REPOS_KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ReposPage> => {
      const { data, error } = await api.GET('/api/v1/repos', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export type AddRepo = components['schemas']['CreateRepoRequest'];
export type AddOutcome = { ok: true } | { ok: false; code: string; message: string };

/** Registers a repo; on success the list is read again so the new repo appears in it. */
export function useAddRepo() {
  const queryClient = useQueryClient();
  return async (body: AddRepo): Promise<AddOutcome> => {
    const { error } = await api.POST('/api/v1/repos', { body });
    if (error !== undefined) return { ok: false, ...hubError(error) };
    await queryClient.invalidateQueries({ queryKey: REPOS_KEY });
    return { ok: true };
  };
}

export type RepoChange = components['schemas']['UpdateRepoRequest'];

/** Changes one repo; on success the list is read again so the card shows what the hub now holds. */
export function useUpdateRepo() {
  const queryClient = useQueryClient();
  return async (repoId: string, body: RepoChange): Promise<AddOutcome> => {
    const { error } = await api.PATCH('/api/v1/repos/{repoId}', {
      params: { path: { repoId } },
      body,
    });
    if (error !== undefined) return { ok: false, ...hubError(error) };
    await queryClient.invalidateQueries({ queryKey: REPOS_KEY });
    return { ok: true };
  };
}

export type ScanOutcome =
  | { ok: true; queued: true }
  /** The hub did not queue it: `status` says why (running, or already succeeded or died). */
  | { ok: true; queued: false; status: 'queued' | 'running' | 'succeeded' | 'dead' }
  | { ok: false; code: string; message: string };

/** Queues a scan of the head of the tracked branch; `force` runs one that already finished again. */
export function useScanRepo() {
  return async (repoId: string, force: boolean): Promise<ScanOutcome> => {
    const { data, error } = await api.POST('/api/v1/repos/{repoId}/scans', {
      params: { path: { repoId } },
      body: { type: 'incremental', force },
    });
    if (data === undefined) return { ok: false, ...hubError(error) };
    return data.accepted
      ? { ok: true, queued: true }
      : { ok: true, queued: false, status: data.scan.status };
  };
}
