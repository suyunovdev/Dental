import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

export interface TableParams {
  page: number;
  pageSize: number;
  search: string;
}

export interface UseTableParamsOptions {
  defaultPage?: number;
  defaultPageSize?: number;
  defaultSearch?: string;
}

/**
 * URLSearchParams dan jadval parametrlarini xavfsiz o'qiydi
 */
export function parseTableSearchParams(
  searchParams: URLSearchParams,
  options?: UseTableParamsOptions,
): TableParams {
  const defaultPage = options?.defaultPage ?? 1;
  const defaultPageSize = options?.defaultPageSize ?? 20;
  const defaultSearch = options?.defaultSearch ?? '';

  const page = parseInt(searchParams.get('page') || '', 10);
  const pageSize = parseInt(searchParams.get('pageSize') || '', 10);
  const search = searchParams.get('search') || '';

  return {
    page: !Number.isNaN(page) && page > 0 ? page : defaultPage,
    pageSize: !Number.isNaN(pageSize) && pageSize > 0 ? Math.min(pageSize, 100) : defaultPageSize,
    search: search || defaultSearch,
  };
}

/**
 * Yangi jadval parametrlarini mavjud URLSearchParams nusxasiga yozadi (boshqa query parametrlarni saqlagan holda)
 */
export function buildTableSearchParams(
  prev: URLSearchParams,
  nextParams: TableParams,
  defaultPageSize = 20,
): URLSearchParams {
  const next = new URLSearchParams(prev);

  if (nextParams.page > 1) {
    next.set('page', String(nextParams.page));
  } else {
    next.delete('page');
  }

  if (nextParams.pageSize !== defaultPageSize) {
    next.set('pageSize', String(nextParams.pageSize));
  } else {
    next.delete('pageSize');
  }

  if (nextParams.search.trim()) {
    next.set('search', nextParams.search.trim());
  } else {
    next.delete('search');
  }

  return next;
}

/**
 * Jadval parametrlari (sahifalash va qidiruv)ni boshqaruvchi hook
 * Arxitektura talabi: sahifa raqami va qidiruv so'zi React Router URL query string'da saqlanadi
 * (bemorlar yoki xizmatlar ro'yxatida "Orqaga" bosilganda holat yo'qolmaydi)
 */
export function useTableParams(options?: UseTableParamsOptions) {
  const defaultPage = options?.defaultPage ?? 1;
  const defaultPageSize = options?.defaultPageSize ?? 20;
  const defaultSearch = options?.defaultSearch ?? '';

  const [searchParams, setSearchParams] = useSearchParams();

  const params = useMemo(
    () => parseTableSearchParams(searchParams, { defaultPage, defaultPageSize, defaultSearch }),
    [searchParams, defaultPage, defaultPageSize, defaultSearch],
  );

  const updateParams = useCallback(
    (updater: (current: TableParams) => TableParams) => {
      setSearchParams(
        (prev) => {
          const current = parseTableSearchParams(prev, {
            defaultPage,
            defaultPageSize,
            defaultSearch,
          });
          return buildTableSearchParams(prev, updater(current), defaultPageSize);
        },
        { replace: true },
      );
    },
    [setSearchParams, defaultPage, defaultPageSize, defaultSearch],
  );

  const setPage = useCallback(
    (page: number) => {
      updateParams((prev) => ({ ...prev, page }));
    },
    [updateParams],
  );

  const setPageSize = useCallback(
    (pageSize: number) => {
      // Sahifa hajmi o'zgarganda birinchi sahifaga qaytish standart amaliyot
      updateParams((prev) => ({ ...prev, page: 1, pageSize }));
    },
    [updateParams],
  );

  const setSearch = useCallback(
    (search: string) => {
      // Qidiruv o'zgarganda birinchi sahifaga qaytish kerak
      updateParams((prev) => ({ ...prev, page: 1, search }));
    },
    [updateParams],
  );

  const reset = useCallback(() => {
    updateParams(() => ({ page: defaultPage, pageSize: defaultPageSize, search: defaultSearch }));
  }, [defaultPage, defaultPageSize, defaultSearch, updateParams]);

  return {
    params,
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    setPage,
    setPageSize,
    setSearch,
    reset,
  };
}
