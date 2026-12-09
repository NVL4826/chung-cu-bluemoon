import { useCallback, useEffect, useState } from 'react';
import type { Page } from '../types/domain';
import { errorMessage } from '../services/api';

/** Loads one page at a time from a paged endpoint and exposes reload controls. */
export function usePagedList<T>(loader: (page: number) => Promise<Page<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (target: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await loader(target);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
    // loader identity changes per render in callers; page is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const reload = useCallback(() => load(page), [load, page]);

  return { items, total, page, setPage, loading, error, reload };
}
