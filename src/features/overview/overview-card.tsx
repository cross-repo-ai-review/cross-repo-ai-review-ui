import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/form';
import { SpinnerIcon } from '../../components/icons';

export type Tone = 'normal' | 'danger' | 'warning' | 'success';
export interface Stat {
  label: string;
  value: number | string;
  tone?: Tone;
}

const toneClass: Record<Tone, string> = {
  normal: '',
  danger: 'text-danger',
  warning: 'text-warning',
  success: 'text-success',
};

const shell =
  'relative flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm focus-within:ring-2 focus-within:ring-accent';

/** What a card shows while its numbers are on the way, or when they could not be read. */
export interface CardQuery {
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  isFetching: boolean;
  refetch: () => unknown;
}

/**
 * One summary of a screen. The heading holds the link and stretches over the whole card, so a click
 * anywhere goes to the screen and a screen reader hears one link named for the screen. A button
 * inside the card (Try again) sits above that link.
 */
export function OverviewCard({
  to,
  title,
  icon,
  query,
  stats,
  note,
}: {
  to: string;
  title: string;
  icon: ReactNode;
  query: CardQuery;
  stats: readonly Stat[] | undefined;
  note?: string | undefined;
}) {
  return (
    <section className={`${shell} hover:border-accent`} aria-labelledby={`card-${to}`}>
      <h2 id={`card-${to}`} className="flex items-center gap-2 text-lg font-semibold">
        <span className="text-accent">{icon}</span>
        <Link to={to} className="after:absolute after:inset-0 focus:outline-none">
          {title}
        </Link>
      </h2>
      {query.isPending ? (
        <p className="flex items-center gap-2 text-fg-muted" role="status">
          <SpinnerIcon />
          Loading…
        </p>
      ) : query.isError ? (
        <div className="flex flex-col items-start gap-2" role="alert">
          <p className="text-danger">Could not load this summary. {query.error?.message}</p>
          <Button
            type="button"
            busy={query.isFetching}
            onClick={() => void query.refetch()}
            className="relative z-10 inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-4 font-medium"
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {stats?.map((s) => (
              <div key={s.label}>
                <dt className="text-sm text-fg-muted">{s.label}</dt>
                <dd className={`text-2xl font-semibold ${toneClass[s.tone ?? 'normal']}`}>
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
          {note !== undefined && <p className="text-sm text-fg-muted">{note}</p>}
        </>
      )}
    </section>
  );
}

/** The Cost Estimator comes in a later release, so its card is shown and does not link anywhere. */
export function ComingSoonCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={shell} aria-labelledby="card-soon">
      <h2 id="card-soon" className="flex items-center gap-2 text-lg font-semibold">
        <span className="text-fg-muted">{icon}</span>
        {title}
      </h2>
      <p className="text-fg-muted">{children}</p>
      <p className="text-sm font-medium text-fg-muted">Coming in a later release</p>
    </section>
  );
}
