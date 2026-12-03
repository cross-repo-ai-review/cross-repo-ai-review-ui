import { useState } from 'react';
import { CheckCircleIcon } from '../../components/icons';
import { Button } from '../../components/form';
import { useToast } from '../../components/toast';
import { hasRole } from '../../lib/roles';
import { useSession } from '../session/session';
import { GateDetails, gateNotesOf } from './gate-notes';
import { Link, useParams } from 'react-router';
import { DataTable, type Column } from '../../components/data-table';
import { ErrorState, LoadingState } from '../../components/states';
import { useQueryView } from '../../lib/use-query-view';
import {
  categoryWords,
  reviewLink,
  seconds,
  severityTone,
  severityWords,
  statusTone,
  statusWords,
  useReview,
  verdictTone,
  verdictWords,
  rerunnable,
  useRerunReview,
  type ReviewDetail,
  type ReviewFinding,
} from './use-reviews';

const when = (iso: string) => new Date(iso).toLocaleString();
const repoReviewWords = {
  skipped: 'Skipped, the repo has no review prompt',
  loaded: 'Prompt read, the review did not run',
  unreadable: 'Prompt could not be read',
  ran: 'Ran with the repo review prompt',
} as const;

/** One review: how it went, what the PR changes, every finding with its evidence, and what it cost. */
export function ReviewPage() {
  const { repo = '', pr = '', headSha = '' } = useParams();
  const query = useReview({ repo, pr: Number(pr), headSha });
  const view = useQueryView(query);
  const review = query.data;
  const session = useSession();
  const isAdmin = session.status === 'signed-in' && hasRole(session.role, 'admin');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p>
          <Link to="/reviews" className="underline">
            Back to Reviews
          </Link>
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Review</h1>
          {isAdmin && review !== undefined && canRerun(review) && <RerunButton review={review} />}
        </div>
      </div>

      {review === undefined && view.pending && <LoadingState label="Loading the review…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Review"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {review !== undefined && <Body review={review} />}
    </div>
  );
}

/** Only a finished or skipped review of an open PR; the hub also refuses one that is not the newest. */
const canRerun = (review: ReviewDetail) =>
  rerunnable.includes(review.status) && review.prClosedAt === undefined;

function RerunButton({ review }: { review: ReviewDetail }) {
  const rerun = useRerunReview();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const outcome = await rerun({ repo: review.repo, pr: review.pr, headSha: review.headSha });
    setBusy(false);
    if (outcome.ok)
      toast.success(`The review of ${review.repo} #${String(review.pr)} is queued again.`);
    else toast.error(outcome.message);
  };
  return (
    <Button type="button" busy={busy} onClick={() => void run()}>
      Re-run review
    </Button>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-fg-muted">{name}</dt>
      <dd className="break-words">{children}</dd>
    </>
  );
}

function Body({ review }: { review: ReviewDetail }) {
  const changeColumns: Column<ReviewDetail['changes'][number], never>[] = [
    {
      id: 'contract',
      header: 'Contract',
      render: (c) => <code className="break-all">{c.contractId}</code>,
    },
    { id: 'kind', header: 'Kind', render: (c) => c.kind },
    {
      id: 'change',
      header: 'Change',
      render: (c) => ({ removed: 'Removed', added: 'Added', changed: 'Changed' })[c.change],
    },
    {
      id: 'severity',
      header: 'Severity',
      render: (c) => ({ breaking: 'Breaking', risky: 'Risky', safe: 'Safe' })[c.severity],
    },
    {
      id: 'where',
      header: 'Where',
      render: (c) =>
        c.path === undefined ? (
          <span className="text-fg-muted">Not recorded</span>
        ) : (
          <code>
            {c.path}
            {c.line !== undefined && `:${String(c.line)}`}
          </code>
        ),
    },
  ];
  const callColumns: Column<ReviewDetail['modelCalls'][number], never>[] = [
    { id: 'role', header: 'Role', render: (c) => c.role },
    { id: 'prompt', header: 'Prompt', render: (c) => <code>{c.prompt}</code> },
    { id: 'model', header: 'Model', render: (c) => `${c.provider} ${c.model}` },
    { id: 'in', header: 'Tokens In', render: (c) => c.inputTokens },
    { id: 'out', header: 'Tokens Out', render: (c) => c.outputTokens },
    { id: 'time', header: 'Time', render: (c) => seconds(c.durationMs) },
  ];

  return (
    <>
      <dl
        aria-label="The review"
        className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-lg border border-border bg-surface-muted p-4"
      >
        <Fact name="Repo">
          <Link to={`/repos/${review.repo}`} className="underline">
            {review.repo}
          </Link>
        </Fact>
        <Fact name="Pull Request">
          #{review.pr}
          {review.headRef !== undefined && (
            <>
              {' '}
              <code>{review.headRef}</code>
              {review.baseRef !== undefined && ` into ${review.baseRef}`}
            </>
          )}
          {review.stackedOn !== undefined && `, stacked on #${String(review.stackedOn)}`}
        </Fact>
        <Fact name="Commit">
          <code className="break-all">{review.headSha}</code>
        </Fact>
        <Fact name="Status">
          <span className={`font-medium ${statusTone[review.status]}`} data-status={review.status}>
            {statusWords[review.status]}
          </span>
        </Fact>
        {gateNotesOf(review).length > 0 && (
          <Fact name="Gate">
            <div className="flex flex-col gap-2">
              <GateDetails review={review} />
            </div>
          </Fact>
        )}
        <Fact name="Verdict">
          {review.verdict === undefined ? (
            'None yet'
          ) : (
            <span
              className={`font-medium ${verdictTone[review.verdict]}`}
              data-verdict={review.verdict}
            >
              {verdictWords[review.verdict]}
            </span>
          )}
        </Fact>
        {review.reason !== undefined && (
          <Fact name="Reason">
            {review.reason.message} <code>{review.reason.code}</code>
          </Fact>
        )}
        <Fact name="Started">{when(review.createdAt)}</Fact>
        {review.finishedAt !== undefined && <Fact name="Finished">{when(review.finishedAt)}</Fact>}
        <Fact name="Took">{seconds(review.durationMs)}</Fact>
        {review.repoReview !== undefined && (
          <Fact name="Repo Review">
            {repoReviewWords[review.repoReview]}
            {review.repoReviewNote !== undefined && `, ${review.repoReviewNote}`}
          </Fact>
        )}
        {review.reruns !== undefined && <Fact name="Run Again">{review.reruns} times</Fact>}
        {review.prClosedAt !== undefined && <Fact name="PR Closed">{when(review.prClosedAt)}</Fact>}
      </dl>

      {review.brainBehind === true && (
        <p role="status" className="rounded-lg border border-warning p-3">
          The brain of this repo had not reached the base commit when the review ran, so it may have
          read older code than the PR is based on.
        </p>
      )}

      <section className="flex flex-col gap-3" aria-label="Findings">
        <h2 className="text-lg font-semibold">Findings</h2>
        {review.findings.length === 0 ? (
          <p className="text-fg-muted">
            {review.status === 'succeeded'
              ? 'The review found nothing to report.'
              : 'No findings were kept for this review.'}
          </p>
        ) : (
          <ol className="flex flex-col gap-4">
            {review.findings.map((f) => (
              <Finding key={f.fingerprint} finding={f} />
            ))}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Changes">
        <h2 className="text-lg font-semibold">Changes the PR Makes</h2>
        {review.changes.length === 0 ? (
          <p className="text-fg-muted">The review recorded no changed contracts.</p>
        ) : (
          <DataTable
            caption="Changed contracts"
            columns={changeColumns}
            rows={review.changes}
            rowKey={(c) => `${c.contractId}:${c.change}`}
            busy={false}
          />
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Evidence">
        <h2 className="text-lg font-semibold">What the Review Read</h2>
        {review.brainVersions.length === 0 ? (
          <p className="text-fg-muted">No brain versions were recorded.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {review.brainVersions.map((b) => (
              <li key={b.repoId} className="rounded-md border border-border px-3 py-1">
                <Link to={`/repos/${b.repoId}`} className="underline">
                  {b.repoId}
                </Link>{' '}
                version {b.version}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Model calls">
        <h2 className="text-lg font-semibold">Model Calls</h2>
        {review.modelCalls.length === 0 ? (
          <p className="text-fg-muted">No model was called for this review.</p>
        ) : (
          <>
            {review.tokens !== undefined && (
              <p>
                {review.tokens.input} tokens in and {review.tokens.output} tokens out, in all.
              </p>
            )}
            <DataTable
              caption="Model calls"
              columns={callColumns}
              rows={review.modelCalls}
              rowKey={(c) =>
                `${c.role}:${c.prompt}:${c.model}:${String(c.durationMs)}:${String(c.inputTokens)}`
              }
              busy={false}
            />
          </>
        )}
      </section>

      {(review.conflictsWith.length > 0 || review.dependsOn.length > 0) && (
        <section className="flex flex-col gap-3" aria-label="Related pull requests">
          <h2 className="text-lg font-semibold">Related Pull Requests</h2>
          <Related title="Conflicts with" refs={review.conflictsWith} />
          <Related title="Depends on" refs={review.dependsOn} />
        </section>
      )}
    </>
  );
}

function Related({ title, refs }: { title: string; refs: ReviewDetail['conflictsWith'] }) {
  if (refs.length === 0) return null;
  return (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="list-disc pl-5">
        {refs.map((r) => (
          <li key={`${r.repo}#${String(r.pr)}#${r.headSha}`}>
            <Link to={reviewLink(r)} className="underline">
              {r.repo} #{r.pr}
            </Link>{' '}
            <code>{r.headSha.slice(0, 7)}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Finding({ finding: f }: { finding: ReviewFinding }) {
  return (
    <li
      className="flex flex-col gap-2 rounded-lg border border-border p-4"
      data-severity={f.severity}
    >
      <p className="flex flex-wrap items-center gap-2">
        <span className={`font-semibold ${severityTone[f.severity]}`}>
          {severityWords[f.severity]}
        </span>
        <span className="text-fg-muted">{categoryWords[f.category]}</span>
      </p>
      <p className="text-lg font-medium">{f.title}</p>
      <p>{f.reason}</p>
      <p className="text-sm">
        Provided at{' '}
        <code>
          {f.provider.repo}/{f.provider.path}:{f.provider.line}
        </code>
        {f.provider.side === 'base' && ', as it was before the PR'}
        {f.contractId !== undefined && (
          <>
            {' '}
            for <code className="break-all">{f.contractId}</code>
          </>
        )}
      </p>
      <p className="text-sm text-fg-muted">
        {f.verified ? 'Checked by a second look.' : 'Not checked by a second look.'}
        {f.check === 'unconfirmed' && ' The check could not confirm it.'}
        {f.commented ? ' Commented on the PR.' : ' Not commented on the PR.'}
      </p>
      {f.consumers.length > 0 && (
        <div>
          <p className="font-medium">Who Is Affected</p>
          <ul className="mt-1 flex flex-col gap-2">
            {f.consumers.map((c) => (
              <li key={`${c.repo}:${c.path}:${String(c.line)}`} className="text-sm">
                <code>
                  {c.repo}/{c.path}:{c.line}
                </code>{' '}
                <span className="font-medium">{verdictWords[c.verdict]}</span>
                {c.verified !== undefined && (
                  <Verified by={c.verified.by} message={c.verified.message} />
                )}
                {c.ai !== undefined && (
                  <span className="text-fg-muted">
                    {' '}
                    The model thinks it{' '}
                    {c.ai.assessment === 'unsure' ? 'is unsure' : c.ai.assessment}: {c.ai.reason}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {f.fixes.length > 0 && (
        <div>
          <p className="font-medium">Suggested Fixes</p>
          <ul className="mt-1 flex flex-col gap-2">
            {f.fixes.map((x) => (
              <li key={`${x.repo}:${x.kind}:${x.snippet.slice(0, 40)}`}>
                <p className="text-sm text-fg-muted">
                  In {x.repo},{' '}
                  {x.kind === 'backward-compatible'
                    ? 'a backward compatible change'
                    : 'an update for the consumer'}
                </p>
                <pre className="overflow-x-auto rounded-md border border-border bg-surface-muted p-3 text-sm">
                  {x.snippet}
                </pre>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

const COMPILERS = { tsc: 'the TypeScript compiler', mypy: 'mypy' } as const;

/** A break a compiler confirmed: which one, with its message, not by colour alone. */
function Verified({ by, message }: { by: 'tsc' | 'mypy'; message: string }) {
  return (
    <span className="block text-fg-muted">
      <span className="inline-flex items-center gap-1 font-medium text-success">
        <CheckCircleIcon />
        Verified by {COMPILERS[by]}
      </span>
      : <code className="break-words">{message}</code>
    </span>
  );
}
