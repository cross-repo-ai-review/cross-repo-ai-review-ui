import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useTableState } from './use-table-state';

const start = () => renderHook(() => useTableState<'name' | 'role'>({ sort: 'name' }));

describe('useTableState', () => {
  it('starts on the first page, 20 rows, sorted by the default column ascending, no search', () => {
    const { result } = start();
    expect(result.current.params).toEqual({ limit: 20, sort: 'name', order: 'asc' });
    expect(result.current.page).toBe(1);
  });

  it('sends the search text, and starts again from the first page', () => {
    const { result } = start();
    act(() => {
      result.current.next('c1');
    });
    act(() => {
      result.current.search('ali');
    });
    expect(result.current.params).toEqual({ limit: 20, sort: 'name', order: 'asc', q: 'ali' });
    expect(result.current.page).toBe(1);
    act(() => {
      result.current.search('');
    });
    expect(result.current.params).not.toHaveProperty('q');
  });

  it('flips the direction on the same column and starts ascending on another', () => {
    const { result } = start();
    act(() => {
      result.current.sortBy('name');
    });
    expect(result.current.params).toMatchObject({ sort: 'name', order: 'desc' });
    act(() => {
      result.current.sortBy('role');
    });
    expect(result.current.params).toMatchObject({ sort: 'role', order: 'asc' });
    act(() => {
      result.current.sortBy('role');
    });
    expect(result.current.params).toMatchObject({ sort: 'role', order: 'desc' });
  });

  it('goes forward along the cursors the hub gave, and back along the ones visited', () => {
    const { result } = start();
    act(() => {
      result.current.next('c1');
    });
    act(() => {
      result.current.next('c2');
    });
    expect(result.current.params).toMatchObject({ cursor: 'c2' });
    expect(result.current.page).toBe(3);
    act(() => {
      result.current.previous();
    });
    expect(result.current.params).toMatchObject({ cursor: 'c1' });
    act(() => {
      result.current.previous();
    });
    expect(result.current.params).not.toHaveProperty('cursor');
    act(() => {
      result.current.previous();
    });
    expect(result.current.page).toBe(1);
  });

  it('starts again from the first page when the sort or the page size changes', () => {
    const { result } = start();
    act(() => {
      result.current.next('c1');
    });
    act(() => {
      result.current.sortBy('role');
    });
    expect(result.current.page).toBe(1);
    act(() => {
      result.current.next('c9');
    });
    act(() => {
      result.current.setLimit(50);
    });
    expect(result.current.params).toEqual({ limit: 50, sort: 'role', order: 'asc' });
    expect(result.current.page).toBe(1);
  });
});
