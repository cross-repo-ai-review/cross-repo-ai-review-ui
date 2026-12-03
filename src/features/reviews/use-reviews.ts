import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type Review = components['schemas']['ReviewSummary'];
export type ReviewDetail = components['schemas']['ReviewDetail'];
export type ReviewFinding = components['schemas']['ReviewFinding'];
export type ReviewStatus = Review['status'];
export type Verdict = NonNullable<Review['verdict']>;
type ReviewsPage = components['schemas']['ReviewsPage'];
export type ReviewSort = NonNullable<
  NonNullable<paths['/api/v1/reviews']['get']['parameters']['query']>['sort']
>;

export const REVIEWS_KEY = ['reviews'] as const;

export interface ReviewsParams {
  limit: number;
  sort: ReviewSort;
  order: 'asc' | 'desc';
  q?: string;
  status?: ReviewStatus;
  verdict?: Verdict;
  cursor?: string;
}

/** One page of the reviews, searched, filtered, sorted and cut by the hub. */
export function useReviews(params: ReviewsParams) {
  return useQuery({
    queryKey: [...REVIEWS_KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ReviewsPage> => {
      const { data, error } = await api.GET('/api/v1/reviews', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export interface ReviewKey {
  repo: string;
  pr: number;
  headSha: string;
}

/** How often a review that has not finished is asked for again, so the screen follows it. */
export const REVIEW_POLL_MS = 3_000;
const unfinished: readonly ReviewStatus[] = ['pending', 'waiting', 'running'];

/** The states a review can be run again from; the hub also checks it is the PR's newest. */
export const rerunnable: readonly ReviewStatus[] = ['succeeded', 'failed', 'skipped'];

/** One review with its findings and the evidence behind them, followed while it runs. */
export function useReview(key: ReviewKey) {
  return useQuery({
    queryKey: ['review', key],
    retry: false,
    refetchInterval: (q) =>
      q.state.data !== undefined && unfinished.includes(q.state.data.status)
        ? REVIEW_POLL_MS
        : false,
    queryFn: async (): Promise<ReviewDetail> => {
      const { data, error } = await api.GET('/api/v1/reviews/{repo}/{pr}/{headSha}', {
        params: { path: key },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export type RerunOutcome =
  { ok: true; reruns: number } | { ok: false; code: string; message: string };

/**
 * Puts a finished or skipped review back on the queue, so its comment and check catch up with the
 * brain as it is now. The review and the list are read again after, because its state changed.
 */
export function useRerunReview() {
  const queryClient = useQueryClient();
  return async (key: ReviewKey): Promise<RerunOutcome> => {
    const { data, error } = await api.POST('/api/v1/reviews/{repo}/{pr}/{headSha}/rerun', {
      params: { path: key },
      body: {},
    });
    if (data === undefined) return { ok: false, ...hubError(error) };
    await queryClient.invalidateQueries({ queryKey: ['review', key] });
    await queryClient.invalidateQueries({ queryKey: REVIEWS_KEY });
    return { ok: true, reruns: data.reruns };
  };
}

export const reviewLink = (key: ReviewKey) =>
  `/reviews/${key.repo}/${String(key.pr)}/${key.headSha}`;

/** What a review's state means, in words (never colour alone). */
export const statusWords: Record<ReviewStatus, string> = {
  pending: 'Pending',
  waiting: 'Waiting for the repo to catch up',
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  superseded: 'Replaced by a newer push',
  cancelled: 'Cancelled, the PR was closed',
  skipped: 'Skipped',
};

export const statusTone: Record<ReviewStatus, string> = {
  pending: 'text-fg-muted',
  waiting: 'text-fg-muted',
  running: 'text-warning',
  succeeded: 'text-success',
  failed: 'text-danger',
  superseded: 'text-fg-muted',
  cancelled: 'text-fg-muted',
  skipped: 'text-fg-muted',
};

export const verdictWords: Record<Verdict, string> = {
  'breaks-now': 'Breaks now',
  'breaks-on-upgrade': 'Breaks on upgrade',
  'at-risk': 'At risk',
  'breaks-tests': 'Breaks tests',
  safe: 'Safe',
};

export const verdictTone: Record<Verdict, string> = {
  'breaks-now': 'text-danger',
  'breaks-on-upgrade': 'text-danger',
  'at-risk': 'text-warning',
  'breaks-tests': 'text-warning',
  safe: 'text-success',
};

export const severityWords = { high: 'High', medium: 'Medium', low: 'Low' } as const;
export const severityTone = {
  high: 'text-danger',
  medium: 'text-warning',
  low: 'text-fg-muted',
} as const;

export const categoryWords: Record<ReviewFinding['category'], string> = {
  cross_repo_breaking: 'Breaks another repo',
  static: 'Code problem',
  security: 'Security',
  unit_test: 'Unit test',
  integration: 'Integration',
  pr_conflict: 'Conflicts with another PR',
  missing_use: 'Missing use',
  unlinked_reference: 'May also be affected',
};

export const seconds = (ms: number | undefined) =>
  ms === undefined ? 'Not recorded' : `${(ms / 1000).toFixed(1)} s`;
