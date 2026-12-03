import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type Contract = components['schemas']['ContractSummary'];
type ContractsPage = components['schemas']['ContractsPage'];
export type ContractSort = NonNullable<
  NonNullable<paths['/api/v1/contracts']['get']['parameters']['query']>['sort']
>;
export type Consumers = components['schemas']['ConsumersResponse'];
export type Consumer = Consumers['consumers'][number];
export type Usage = Consumer['usages'][number];

export const CONTRACTS_KEY = ['contracts'] as const;

export interface ContractsParams {
  limit: number;
  sort: ContractSort;
  order: 'asc' | 'desc';
  q?: string;
  cursor?: string;
}

/** One page of the contracts that repos use, searched, sorted and cut by the hub. */
export function useContracts(params: ContractsParams) {
  return useQuery({
    queryKey: [...CONTRACTS_KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ContractsPage> => {
      const { data, error } = await api.GET('/api/v1/contracts', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export interface ConsumersParams {
  contractId: string;
  transitive: boolean;
  limit: number;
  cursor?: string;
}

/** Who uses one contract, with the places, and (if asked) who uses what those users offer. */
export function useConsumers(params: ConsumersParams) {
  return useQuery({
    queryKey: ['consumers', params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Consumers> => {
      const { data, error } = await api.GET('/api/v1/consumers', {
        params: {
          query: {
            contractId: params.contractId,
            limit: params.limit,
            ...(params.transitive && { transitive: 'true' as const }),
            ...(params.cursor !== undefined && { cursor: params.cursor }),
          },
        },
      });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export const contractLink = (contractId: string) =>
  `/uses/contract?id=${encodeURIComponent(contractId)}`;

/** What a kind of contract is, in words. */
export function kindWords(kind: string): string {
  const words = kind.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
