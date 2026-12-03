import { AlertIcon, CheckCircleIcon, InfoIcon } from '../../components/icons';
import type { Review } from './use-reviews';

type Gate = Pick<Review, 'status' | 'blockedBy' | 'override' | 'timedOutAt'>;

export interface GateNote {
  id: 'overridden' | 'override-refused' | 'timed-out';
  /** Short, shown in the list. Never colour alone: the text and the icon say it too. */
  title: string;
  /** One or two sentences for the review page. */
  detail: string;
  tone: string;
}

const failOnWords: Record<NonNullable<Review['blockedBy']>[number], string> = {
  breaks_now: 'breaks now',
  breaks_on_upgrade: 'breaks on upgrade',
  at_risk: 'at risk',
  inrepo_high: 'a high finding in the repo',
};

const OPEN: readonly Review['status'][] = ['pending', 'waiting', 'running'];
const when = (iso: string) => new Date(iso).toLocaleString();

/** What the gate did with a review besides pass or fail: an override and a wait that ran out. */
export function gateNotesOf(review: Gate): GateNote[] {
  const notes: GateNote[] = [];
  const { override } = review;
  if (override !== undefined) {
    const blocked = (review.blockedBy ?? []).map((b) => failOnWords[b]);
    if (override.allowed && blocked.length > 0)
      notes.push({
        id: 'overridden',
        title: `Overridden by ${override.by}`,
        detail: `The check would have failed on: ${blocked.join(', ')}. ${override.by} added the ${override.label} label on ${when(override.at)}, so the check was let through.`,
        tone: 'text-warning',
      });
    else if (override.allowed)
      notes.push({
        id: 'overridden',
        title: `Override label added by ${override.by}`,
        detail: `${override.by} added the ${override.label} label on ${when(override.at)}, but nothing was blocking this review.`,
        tone: 'text-fg-muted',
      });
    else
      notes.push({
        id: 'override-refused',
        title: 'Override refused',
        detail: `${override.by} added the ${override.label} label on ${when(override.at)}, but it did not count.${override.reason === undefined ? '' : ` ${override.reason}`}`,
        tone: 'text-danger',
      });
  }
  if (review.timedOutAt !== undefined)
    notes.push(
      OPEN.includes(review.status)
        ? {
            id: 'timed-out',
            title: 'Not reviewed in time',
            detail: `The wait for a verdict ran out on ${when(review.timedOutAt)}, so the check ended without one. If the review finishes, its own result replaces it.`,
            tone: 'text-warning',
          }
        : {
            id: 'timed-out',
            title: 'Finished after the wait ran out',
            detail: `The wait for a verdict ran out on ${when(review.timedOutAt)} and the check ended early. The review then finished, and its own result replaced that check.`,
            tone: 'text-fg-muted',
          },
    );
  return notes;
}

const iconOf = (id: GateNote['id']) =>
  id === 'overridden' ? <CheckCircleIcon /> : id === 'timed-out' ? <InfoIcon /> : <AlertIcon />;

/** The titles of a review's gate notes, with an icon each, under its status in the list. */
export function GateBadges({ review }: { review: Gate }) {
  const notes = gateNotesOf(review);
  if (notes.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-col gap-1 text-sm">
      {notes.map((n) => (
        <li key={n.id} data-gate={n.id} className={`flex items-center gap-1 ${n.tone}`}>
          {iconOf(n.id)}
          <span>{n.title}</span>
        </li>
      ))}
    </ul>
  );
}

/** The same notes in full, for the review page. */
export function GateDetails({ review }: { review: Gate }) {
  return (
    <>
      {gateNotesOf(review).map((n) => (
        <div key={n.id} data-gate={n.id} className="flex gap-2">
          <span className={n.tone}>{iconOf(n.id)}</span>
          <p>
            <span className={`font-medium ${n.tone}`}>{n.title}.</span> {n.detail}
          </p>
        </div>
      ))}
    </>
  );
}
