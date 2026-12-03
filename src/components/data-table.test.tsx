import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './data-table';

interface Row {
  id: string;
  name: string;
  role: string;
}
type Sort = 'name' | 'role';
const columns: Column<Row, Sort>[] = [
  { id: 'name', header: 'Name', sortKey: 'name', render: (r) => r.name },
  { id: 'role', header: 'Role', sortKey: 'role', render: (r) => r.role },
  { id: 'actions', header: 'Actions', render: (r) => <button type="button">Edit {r.name}</button> },
];
const rows: Row[] = [
  { id: '1', name: 'Ada', role: 'admin' },
  { id: '2', name: 'Bob', role: 'viewer' },
];
const table = (over: Partial<Parameters<typeof DataTable<Row, Sort>>[0]> = {}) => (
  <DataTable
    caption="People"
    columns={columns}
    rows={rows}
    rowKey={(r) => r.id}
    sort="name"
    order="asc"
    onSort={() => undefined}
    busy={false}
    {...over}
  />
);

describe('DataTable', () => {
  it('is a table with a caption, column headers and a row per item', () => {
    render(table());
    expect(screen.getByRole('table', { name: 'People' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Role',
      'Actions',
    ]);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(
      within(screen.getAllByRole('row')[2] as HTMLElement).getByText('viewer'),
    ).toBeInTheDocument();
  });

  it('says which column is sorted and which way, for assistive technology', () => {
    const { rerender } = render(table());
    const header = (name: string) => screen.getByRole('columnheader', { name });
    expect(header('Name')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('Role')).toHaveAttribute('aria-sort', 'none');
    rerender(table({ order: 'desc' }));
    expect(header('Name')).toHaveAttribute('aria-sort', 'descending');
    rerender(table({ sort: 'role' }));
    expect(header('Role')).toHaveAttribute('aria-sort', 'ascending');
  });

  it('makes only the sortable headers buttons, and reports the column pressed', async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(table({ onSort }));
    expect(screen.getByRole('columnheader', { name: 'Actions' })).not.toHaveAttribute('aria-sort');
    expect(
      within(screen.getByRole('columnheader', { name: 'Actions' })).queryByRole('button'),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Role' }));
    expect(onSort).toHaveBeenCalledWith('role');
  });

  it('marks the table busy while the next page is read, and keeps the rows', () => {
    render(table({ busy: true }));
    expect(screen.getByRole('table').parentElement).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Ada')).toBeInTheDocument();
  });

  it('scrolls inside its own box on a narrow screen', () => {
    render(table());
    expect(screen.getByRole('table').parentElement).toHaveClass('overflow-x-auto');
  });
});
