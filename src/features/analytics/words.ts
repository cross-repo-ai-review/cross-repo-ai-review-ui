import type { AnalyticsQuery } from './use-analytics';

type Kind = NonNullable<AnalyticsQuery['kind']>;
type Confidence = NonNullable<AnalyticsQuery['confidence']>;
type Stage = NonNullable<AnalyticsQuery['stage']>;
type Outcome = NonNullable<AnalyticsQuery['outcome']>;

/** Strongest first. Confidence is ordered, so it is drawn as one hue in steps, never as unrelated colours. */
export const CONFIDENCES = [
  'proven',
  'high',
  'possible',
  'unrecorded',
] as const satisfies readonly Confidence[];

export const confidenceWords: Record<(typeof CONFIDENCES)[number], string> = {
  proven: 'Proven',
  high: 'High',
  possible: 'Possible',
  unrecorded: 'Not Recorded',
};

/** How strong each step is. More confident means more solid, in both themes, and every mark is also labelled. */
export const confidenceShade: Record<(typeof CONFIDENCES)[number], string> = {
  proven: 'bg-accent',
  high: 'bg-accent/70',
  possible: 'bg-accent/40',
  unrecorded: 'bg-fg-muted/30',
};

/** The life of a finding, in the order a person reads it. */
export const OUTCOMES = [
  'open',
  'fixed',
  'overridden',
  'dismissed',
  'merged_unresolved',
  'closed_unmerged',
  'unrecorded',
] as const satisfies readonly Outcome[];

export const outcomeWords: Record<(typeof OUTCOMES)[number], string> = {
  open: 'Open',
  fixed: 'Fixed before merge',
  overridden: 'Overridden',
  dismissed: 'Dismissed',
  merged_unresolved: 'Merged unresolved',
  closed_unmerged: 'Closed without merging',
  unrecorded: 'Not recorded',
};

export const outcomeHints: Record<(typeof OUTCOMES)[number], string> = {
  open: 'The PR is still open.',
  fixed: 'A later push no longer had the finding.',
  overridden: 'The override label let it through.',
  dismissed: 'Marked not useful. Nothing sets this yet.',
  merged_unresolved: 'The PR merged with the finding still open.',
  closed_unmerged: 'The PR closed without merging.',
  unrecorded: 'Found before outcomes were kept.',
};

export const STAGES = [
  'consumer-build',
  'deploy',
  'runtime',
  'none',
] as const satisfies readonly Stage[];

export const stageWords: Record<(typeof STAGES)[number], string> = {
  'consumer-build': 'Consumer build',
  deploy: 'Deploy or migration',
  runtime: 'Runtime',
  none: 'No stage',
};

export const stageHints: Record<(typeof STAGES)[number], string> = {
  'consumer-build': 'A consumer breaks when it upgrades.',
  deploy: 'It breaks when a migration or a config change goes out.',
  runtime: 'It breaks in production, when the services talk.',
  none: 'About no contract, so there is no stage to estimate.',
};

export const KINDS = [
  'component',
  'function',
  'class',
  'type',
  'value',
  'federation-module',
  'package',
  'http-endpoint',
  'api-operation',
  'event',
  'db-table',
  'db-column',
  'env-var',
  'config-key',
  'deploy-output',
  'browser-state',
  'micro-frontend-app',
  'none',
] as const satisfies readonly Kind[];

export const kindWords = (kind: string): string =>
  kind === 'none' ? 'No contract' : kind.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

export const percent = (part: number, whole: number): string =>
  whole === 0 ? '0%' : `${String(Math.round((part / whole) * 100))}%`;
