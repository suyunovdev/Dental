import type { ReactNode } from 'react';
import axios from 'axios';
import { Result, Skeleton } from 'antd';
import { getErrorMessage } from '@/api/client';
import { ErrorState } from '@/components';

interface QueryLike {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

/** Tab ichidagi yuklanish/xato: 403 bo'lsa tushunarli xabar (T-42, 2-band) */
export function TabState({ query, children }: { query: QueryLike; children: () => ReactNode }) {
  if (query.isPending) return <Skeleton active paragraph={{ rows: 5 }} />;
  if (query.isError) {
    if (axios.isAxiosError(query.error) && query.error.response?.status === 403) {
      return (
        <Result
          status="403"
          title="Bu ma'lumotni ko'rishga ruxsatingiz yo'q"
          subTitle="Tibbiy ma'lumotni faqat bemorni davolayotgan shifokor va rahbar ko'radi"
        />
      );
    }
    return <ErrorState message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />;
  }
  return <>{children()}</>;
}
