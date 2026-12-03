import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components, paths } from '../../api/schema';

export type User = components['schemas']['User'];
export type UserRole = User['role'];
type UsersPage = components['schemas']['UsersPage'];
export type AddUser = components['schemas']['AddUserRequest'];

export type Outcome = { ok: true } | { ok: false; code: string; message: string };

const KEY = ['users'] as const;

export type UserSort = NonNullable<
  NonNullable<paths['/api/v1/users']['get']['parameters']['query']>['sort']
>;
export interface UsersParams {
  limit: number;
  sort: UserSort;
  order: 'asc' | 'desc';
  q?: string;
  cursor?: string;
}

/** One page of the people, searched, sorted and cut by the hub; the previous page stays while the next loads. */
export function useUsers(params: UsersParams) {
  return useQuery({
    queryKey: [...KEY, params],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<UsersPage> => {
      const { data, error } = await api.GET('/api/v1/users', { params: { query: params } });
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

/** Every change ends by reading the list again, so the screen shows what the hub now holds. */
export function useUserActions() {
  const queryClient = useQueryClient();
  const done = async (): Promise<Outcome> => {
    await queryClient.invalidateQueries({ queryKey: KEY });
    return { ok: true };
  };
  return {
    add: async (body: AddUser): Promise<Outcome> => {
      const { error } = await api.POST('/api/v1/users', { body });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
    change: async (id: string, body: { role?: UserRole; enabled?: boolean }): Promise<Outcome> => {
      const { error } = await api.PATCH('/api/v1/users/{id}', {
        params: { path: { id } },
        body,
      });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
    remove: async (id: string): Promise<Outcome> => {
      const { error } = await api.DELETE('/api/v1/users/{id}', {
        params: { path: { id }, query: {} },
      });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
    sendNewPassword: async (id: string): Promise<Outcome> => {
      const { error } = await api.POST('/api/v1/users/{id}/reset-password', {
        params: { path: { id } },
        body: {},
      });
      return error === undefined ? done() : { ok: false, ...hubError(error) };
    },
  };
}
