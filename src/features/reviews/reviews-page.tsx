import { GateBadges } from './gate-notes';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ActionsMenu } from '../../components/actions-menu';
import { DataTable, type Column } from '../../components/data-table';
import { SelectField } from '../../components/form';
import { Pagination } from '../../components/pagination';
import { SearchBox } from '../../components/search-box';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useQueryView } from '../../lib/use-query-view';
import { useTableState } from '../../lib/use-table-state';
import {
  reviewLink,
  statusTone,
  statusWords,
  useReviews,
  verdictTone,
  verdictWords,
  type Review,
  type ReviewSort,
  type ReviewStatus,
  type Verdict,
} from './use-reviews';

const statusOptions = [
  { value: '', label: 'All' },
  ...(Object.keys(statusWords) as ReviewStatus[]).map((value) => ({
    value,
    label: statusWords[value],
  })),
];
const verdictOptions = [
  { value: '', label: 'All' },
  ...(Object.keys(verdictWords) as Verdict[]).map((value) => ({
    value,
    label: verdictWords[value],
  })),
];

/** Every PR review the hub has run, newest change first. */
export function ReviewsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const start = params.get('q') ?? '';
  const table = useTableState<ReviewSort>({ sort: 'updatedAt', order: 'desc', q: start });
  const [status, setStatus] = useState<ReviewStatus | ''>('');
  const [verdict, setVerdict] = useState<Verdict | ''>('');
  const query = useReviews({
    ...table.params,
    ...(status !== '' && { status }),
    ...(verdict !== '' && { verdict }),
  });
  const view = useQueryView(query);
  const page = query.data;
  const offset = (table.page - 1) * table.limit;
  const filtered = table.q !== '' || status !== '' || verdict !== '';

  const columns: Column<Review, ReviewSort>[] = [
    {
      id: 'repo',
      header: 'Repo',
      sortKey: 'repo',
      render: (r) => (
        <Link to={`/repos/${r.repo}`} className="font-medium underline">
          {r.repo}
        </Link>
      ),
    },
    {
      id: 'pr',
      header: 'PR',
      sortKey: 'pr',
      render: (r) => (
        <Link to={reviewLink(r)} className="underline">
          #{r.pr}
        </Link>
      ),
    },
    {
      id: 'branch',
      header: 'Branch',
      render: (r) =>
        r.headRef === undefined ? (
          <span className="text-fg-muted">Not recorded</span>
        ) : (
          <span>
            <code>{r.headRef}</code>
            {r.baseRef !== undefined && <span className="text-fg-muted"> into {r.baseRef}</span>}
          </span>
        ),
    },
    {
      id: 'commit',
      header: 'Commit',
      render: (r) => <code title={r.headSha}>{r.headSha.slice(0, 7)}</code>,
    },
    {
      id: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (r) => (
        <div>
          <span data-status={r.status} className={`font-medium ${statusTone[r.status]}`}>
            {statusWords[r.status]}
          </span>
          <GateBadges review={r} />
        </div>
      ),
    },
    {
      id: 'verdict',
      header: 'Verdict',
      sortKey: 'verdict',
      render: (r) =>
        r.verdict === undefined ? (
          <span className="text-fg-muted">None yet</span>
        ) : (
          <span data-verdict={r.verdict} className={`font-medium ${verdictTone[r.verdict]}`}>
            {verdictWords[r.verdict]}
          </span>
        ),
    },
    { id: 'findings', header: 'Findings', render: (r) => r.findings },
    {
      id: 'updated',
      header: 'Updated',
      sortKey: 'updatedAt',
      render: (r) => <time dateTime={r.updatedAt}>{new Date(r.updatedAt).toLocaleString()}</time>,
    },
    {
      id: 'actions',
      header: 'Actions',
      render: (r) => (
        <ActionsMenu
          label={`Actions for ${r.repo} PR ${String(r.pr)} at ${r.headSha.slice(0, 7)}`}
          items={[
            {
              id: 'open',
              label: 'View Review',
              onSelect: () => {
                void navigate(reviewLink(r));
              },
            },
            {
              id: 'repo',
              label: 'View Repo',
              onSelect: () => {
                void navigate(`/repos/${r.repo}`);
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Reviews</h1>
        <p className="text-fg-muted">
          Every pull request the hub has reviewed, newest change first. A review is of one PR at one
          commit, so a new push starts a new row and the older one is marked as replaced.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3" data-testid="table-toolbar">
        <SearchBox label="Search reviews" onSearch={table.search} initialValue={start} />
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label="Status"
            name="review-status"
            value={status}
            options={statusOptions}
            onChange={(e) => {
              setStatus(e.target.value as ReviewStatus | '');
              table.firstPage();
            }}
          />
          <SelectField
            label="Verdict"
            name="review-verdict"
            value={verdict}
            options={verdictOptions}
            onChange={(e) => {
              setVerdict(e.target.value as Verdict | '');
              table.firstPage();
            }}
          />
        </div>
      </div>

      {page === undefined && view.pending && <LoadingState label="Loading the reviews…" />}
      {view.failure !== undefined && (
        <ErrorState
          title="Could Not Load the Reviews"
          message={view.failure.message}
          onRetry={() => void query.refetch()}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && page.items.length === 0 && (
        <EmptyState title={filtered ? 'No Reviews Match' : 'No Reviews Yet'}>
          {filtered
            ? 'No review matches the search and the filters.'
            : 'A review appears here when a pull request is opened or pushed to in a tracked repo and the GitHub App is connected.'}
        </EmptyState>
      )}
      {page !== undefined && page.items.length > 0 && (
        <DataTable
          caption="Reviews"
          columns={columns}
          rows={page.items}
          rowKey={(r) => `${r.repo}#${String(r.pr)}#${r.headSha}`}
          sort={table.sort}
          order={table.order}
          onSort={table.sortBy}
          busy={query.isFetching}
        />
      )}
      {page !== undefined && (
        <Pagination
          from={offset + 1}
          to={offset + page.items.length}
          total={page.total}
          pageSize={table.limit}
          hasPrevious={table.page > 1}
          hasNext={page.nextCursor !== null}
          busy={query.isFetching}
          onPrevious={table.previous}
          onNext={() => {
            if (page.nextCursor !== null) table.next(page.nextCursor);
          }}
          onPageSize={table.setLimit}
        />
      )}
    </div>
  );
}
