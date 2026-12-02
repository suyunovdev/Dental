import { Result } from 'antd';
import { ToolOutlined } from '@ant-design/icons';
import { useMatches } from 'react-router';

import type { Role } from '@/api/auth';

export interface RouteHandle {
  title: string;
  task: string;
  /** `routes.ts` dagi rollar: RequireRole va header sarlavhasi shundan oladi. */
  roles: Role[] | null;
}

/** Hali qurilmagan sahifa o'rnida turadi. Sarlavha va task raqami route `handle` idan olinadi. */
export default function PlaceholderPage() {
  const matches = useMatches();
  const handle = matches.at(-1)?.handle as RouteHandle | undefined;

  return (
    <Result
      icon={<ToolOutlined />}
      title={`${handle?.title ?? 'Sahifa'} — tez orada`}
      subTitle={handle ? `Bu sahifa ${handle.task} vazifasida quriladi` : undefined}
    />
  );
}
