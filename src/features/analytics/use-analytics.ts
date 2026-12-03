import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type AnalyticsReport = components['schemas']['AnalyticsReport'];
export type AnalyticsQuery = NonNullable<paths['/api/v1/analytics']['get']['parameters']['query']>;

export const ANALYTICS_KEY = ['analytics'] as const;

/** The report for the filters, from the hub's nightly rollup. The previous answer stays while a new one loads. */
export function useAnalytics(params: AnalyticsQuery, enabled = true) {
  return useQuery({
    queryKey: [...ANALYTICS_KEY, params],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<AnalyticsReport> => {
      const { data, error } = await api.GET('/api/v1/analytics', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}
