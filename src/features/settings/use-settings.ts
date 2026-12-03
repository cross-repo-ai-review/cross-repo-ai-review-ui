import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client';
import { hubError } from '../../api/hub-error';
import type { components } from '../../api/schema';

export type PlatformSettings = components['schemas']['PlatformSettings'];
export type SettingGroup = PlatformSettings['groups'][number];
export type Setting = SettingGroup['settings'][number];
export type DeploymentSetting = PlatformSettings['deployment'][number];
/** What a setting holds: a whole number, a text, or a list of texts, as its `kind` says. */
export type SettingValue = Setting['value'];

export const PLATFORM_SETTINGS_KEY = ['platform-settings'] as const;

/** Every setting of the hub with its value, its default and where the value comes from. */
export function usePlatformSettings() {
  return useQuery({
    queryKey: PLATFORM_SETTINGS_KEY,
    retry: false,
    queryFn: async (): Promise<PlatformSettings> => {
      const { data, error } = await api.GET('/api/v1/settings/platform');
      if (data === undefined) throw new Error(hubError(error).message);
      return data;
    },
  });
}

export type ChangeOutcome = { ok: true } | { ok: false; message: string };

/**
 * Changes some settings in one call: a value sets one, `null` puts it back to the deployment value
 * or the default. The settings are read again after, so the screen shows what the hub now says.
 */
export function useChangeSettings() {
  const queryClient = useQueryClient();
  return async (changes: Record<string, SettingValue | null>): Promise<ChangeOutcome> => {
    const { data, error } = await api.PATCH('/api/v1/settings/platform', { body: { changes } });
    if (data === undefined) return { ok: false, message: hubError(error).message };
    queryClient.setQueryData(PLATFORM_SETTINGS_KEY, data);
    return { ok: true };
  };
}
