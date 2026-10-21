import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { usePagedList } from '../components/usePagedList';
import type { Page } from '../types/domain';

const pageOf = (page: number): Page<string> => ({
  content: page === 0 ? ['first'] : [],
  totalElements: 1,
  totalPages: 1,
  number: page,
  size: 20,
});

describe('usePagedList', () => {
  it('starts at page 0 and loads the first page', async () => {
    const loader = vi.fn(async (page: number) => pageOf(page));
    const { result } = renderHook(() => usePagedList(loader));

    expect(result.current.page).toBe(0);
    await waitFor(() => expect(result.current.items).toEqual(['first']));
    expect(loader).toHaveBeenCalledWith(0);
  });

  it('updates page when setPage is called', async () => {
    const loader = vi.fn(async (page: number) => pageOf(page));
    const { result } = renderHook(() => usePagedList(loader));

    act(() => result.current.setPage(2));

    expect(result.current.page).toBe(2);
    await waitFor(() => expect(loader).toHaveBeenCalledWith(2));
  });
});
