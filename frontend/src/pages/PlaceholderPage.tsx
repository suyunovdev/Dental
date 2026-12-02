import { Result } from 'antd';
import { ToolOutlined } from '@ant-design/icons';
import { useMatches } from 'react-router';

export interface RouteHandle {
  title: string;
  task: string;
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
