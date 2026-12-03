import { Button, SelectField, TextField } from '../../components/form';
import { useRepos } from '../repos/use-repos';
import type { AnalyticsQuery } from './use-analytics';
import {
  CONFIDENCES,
  KINDS,
  OUTCOMES,
  STAGES,
  confidenceWords,
  kindWords,
  outcomeWords,
  stageWords,
} from './words';

const all = { value: '', label: 'All' };

/** The filters above the charts, in one row. They live in the address, so a view can be shared. */
export function AnalyticsFilters({
  value,
  problem,
  onChange,
  onClear,
}: {
  value: AnalyticsQuery;
  /** A range that runs backwards, said at the field before anything is asked. */
  problem: string | undefined;
  onChange: (name: keyof AnalyticsQuery, next: string) => void;
  onClear: () => void;
}) {
  const repos = useRepos({ limit: 200, sort: 'repoId', order: 'asc' });
  const repoIds = (repos.data?.items ?? []).map((r) => r.repoId);
  if (value.repo !== undefined && !repoIds.includes(value.repo)) repoIds.push(value.repo);
  const set = (name: keyof AnalyticsQuery) => (e: { target: { value: string } }) => {
    onChange(name, e.target.value);
  };
  const filtered = Object.values(value).some((v) => v !== undefined);
  return (
    <form
      aria-label="Filters"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextField
          label="From"
          type="date"
          name="from"
          value={value.from ?? ''}
          onChange={set('from')}
          error={problem}
        />
        <TextField label="To" type="date" name="to" value={value.to ?? ''} onChange={set('to')} />
        <SelectField
          label="Repo"
          name="repo"
          value={value.repo ?? ''}
          options={[all, ...repoIds.map((id) => ({ value: id, label: id }))]}
          onChange={set('repo')}
        />
        <SelectField
          label="Contract Kind"
          name="kind"
          value={value.kind ?? ''}
          options={[all, ...KINDS.map((k) => ({ value: k, label: kindWords(k) }))]}
          onChange={set('kind')}
        />
        <SelectField
          label="Confidence"
          name="confidence"
          value={value.confidence ?? ''}
          options={[all, ...CONFIDENCES.map((c) => ({ value: c, label: confidenceWords[c] }))]}
          onChange={set('confidence')}
        />
        <SelectField
          label="Estimated Stage"
          name="stage"
          value={value.stage ?? ''}
          options={[all, ...STAGES.map((s) => ({ value: s, label: stageWords[s] }))]}
          onChange={set('stage')}
        />
        <SelectField
          label="Outcome"
          name="outcome"
          value={value.outcome ?? ''}
          options={[all, ...OUTCOMES.map((o) => ({ value: o, label: outcomeWords[o] }))]}
          onChange={set('outcome')}
        />
        {filtered && (
          <div className="flex items-end">
            <Button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-11 items-center rounded-md border border-border px-4"
            >
              Clear filters
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}
