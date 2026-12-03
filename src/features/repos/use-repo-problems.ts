import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type RepoProblem = components['schemas']['RepoProblem'];
type ProblemsPage = components['schemas']['RepoProblemsPage'];
export type ProblemSort = NonNullable<
  NonNullable<paths['/api/v1/repos/{repoId}/problems']['get']['parameters']['query']>['sort']
>;

export interface ProblemsParams {
  limit: number;
  sort: ProblemSort;
  order: 'asc' | 'desc';
  q?: string;
  cursor?: string;
}

/** One page of the files the latest scan of a repo could not read, searched, sorted and cut by the hub. */
export function useProblems(repoId: string, params: ProblemsParams, enabled: boolean) {
  return useQuery({
    queryKey: ['repo', repoId, 'problems', params],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ProblemsPage> => {
      const { data, error } = await api.GET('/api/v1/repos/{repoId}/problems', {
        params: { path: { repoId }, query: params },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

/** What the technologies the hub detects but no extractor reads are, in words. Unknown ones show as the hub names them. */
const TECHNOLOGIES: Record<string, { name: string; what: string }> = {
  'deployment-config': {
    name: 'Deployment Configuration',
    what: 'Dockerfiles, Compose files, Kubernetes manifests and CI pipelines.',
  },
  go: { name: 'Go', what: 'Go code.' },
};

export const technologyOf = (id: string): { name: string; what?: string } =>
  TECHNOLOGIES[id] ?? { name: id };
