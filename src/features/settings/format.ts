import type { Setting, SettingValue } from './use-settings';

const count = (n: number) => n.toLocaleString('en-US');

/** How long a number of milliseconds is, in the biggest whole unit: 600000 is "10 minutes". */
export function duration(ms: number): string {
  if (ms === 0) return '0';
  const units: [string, number][] = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
    ['second', 1_000],
  ];
  for (const [name, size] of units) {
    if (ms >= size && ms % size === 0) {
      const n = ms / size;
      return `${count(n)} ${name}${n === 1 ? '' : 's'}`;
    }
  }
  return `${count(ms)} milliseconds`;
}

const isMilliseconds = (s: Setting) => s.unit === 'milliseconds';

/** A value as a person reads it: with thousands separators, the unit, and for milliseconds the duration. */
export function shown(setting: Setting, value: SettingValue): string {
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'string') return value === '' ? 'Empty, off' : value;
  if (isMilliseconds(setting)) {
    if (value === 0) return 'Off';
    return `${count(value)} ms (${duration(value)})`;
  }
  return `${count(value)}${setting.unit === undefined ? '' : ` ${setting.unit}`}`;
}

const isHostList = (s: Pick<Setting, 'key'>) => s.key === 'git.allowedHosts';

/** What goes in the input for a value. */
export function fieldText(value: SettingValue): string {
  return Array.isArray(value) ? value.join(', ') : String(value);
}

export type Parsed = { ok: true; value: SettingValue } | { ok: false; problem: string };

/** What an admin typed, as the value the hub wants, or what is wrong with it. The hub checks the limits. */
export function parseField(
  setting: Pick<Setting, 'key' | 'kind' | 'options'>,
  text: string,
): Parsed {
  const t = text.trim();
  switch (setting.kind) {
    case 'integer':
      return /^\d+$/.test(t)
        ? { ok: true, value: Number(t) }
        : { ok: false, problem: 'Enter a whole number.' };
    case 'list': {
      const items = t
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item !== '');
      // Only the allowed hosts must not be empty. The hub checks the rest of each list.
      return items.length > 0 || !isHostList(setting)
        ? { ok: true, value: items }
        : { ok: false, problem: 'Enter at least one host, separated by commas.' };
    }
    case 'choice':
      return setting.options?.includes(t) === true
        ? { ok: true, value: t }
        : { ok: false, problem: 'Choose one of the options.' };
    case 'text':
      return t === '' ? { ok: false, problem: 'Enter a value.' } : { ok: true, value: t };
    case 'url':
      return t === '' ? { ok: false, problem: 'Enter an address.' } : { ok: true, value: t };
    case 'schedule':
      return { ok: true, value: t };
  }
}

/** What an input accepts, under it. */
export function hintOf(setting: Setting): string {
  const parts: string[] = [];
  if (setting.kind === 'integer') {
    const min = setting.min;
    const max = setting.max;
    if (setting.unit !== undefined) parts.push(`In ${setting.unit}.`);
    if (min !== undefined && max !== undefined) parts.push(`${count(min)} to ${count(max)}.`);
    else if (min !== undefined) parts.push(`At least ${count(min)}.`);
  }
  if (setting.kind === 'list')
    parts.push(isHostList(setting) ? 'Separate hosts with commas.' : 'Separate items with commas.');
  if (setting.kind === 'schedule')
    parts.push('A five-field cron expression in UTC, or empty to turn it off.');
  parts.push(setting.applies === 'live' ? 'Applies at once.' : 'Applies after a restart.');
  return parts.join(' ');
}

/** Where a value comes from, in words (never colour alone). */
export function sourceWords(setting: Setting): string {
  switch (setting.source) {
    case 'default':
      return 'Default';
    case 'deployment':
      return 'Deployment, from the environment';
    case 'custom':
      return setting.deploymentValue === undefined
        ? 'Custom'
        : `Custom, overrides the deployment value ${shown(setting, setting.deploymentValue)}`;
  }
}

/** When a change takes effect, for the toast after a save or a reset. */
export function whenApplied(settings: readonly Pick<Setting, 'applies'>[]): string {
  const live = settings.filter((s) => s.applies === 'live').length;
  const restart = settings.length - live;
  const many = settings.length !== 1;
  if (restart === 0) return `${many ? 'They apply' : 'It applies'} at once.`;
  if (live === 0)
    return `${many ? 'They apply' : 'It applies'} after the hub and the worker restart.`;
  return `${String(live)} apply at once and ${String(restart)} after the hub and the worker restart.`;
}

/** What a reset gives back: the deployment value if there is one, else the default. */
export function resetsTo(setting: Setting): string {
  return setting.deploymentValue === undefined
    ? `its default, ${shown(setting, setting.default)}`
    : `the deployment value, ${shown(setting, setting.deploymentValue)}`;
}
