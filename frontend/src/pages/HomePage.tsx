import { Alert, Card, Descriptions, Skeleton, Typography } from 'antd';
import { Link } from 'react-router';
import { useHealth } from '@/api/health';
import { getErrorMessage } from '@/api/client';
import { pageRoutes } from '@/app/routes';

/**
 * Vaqtinchalik bosh sahifa: T-21 da rolga qarab yo'naltirish bilan almashadi.
 * useHealth() — query hook namunasi (frontend/README.md).
 */
export default function HomePage() {
  const health = useHealth();

  return (
    <>
      <Typography.Title level={3}>Dental</Typography.Title>

      <Card title="Tizim holati" style={{ marginBottom: 16 }}>
        {health.isPending && <Skeleton active paragraph={{ rows: 2 }} />}
        {health.isError && <Alert type="error" showIcon title={getErrorMessage(health.error)} />}
        {health.isSuccess && (
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Server">{health.data.status}</Descriptions.Item>
            <Descriptions.Item label="Baza">{health.data.db}</Descriptions.Item>
            <Descriptions.Item label="Versiya">{health.data.version}</Descriptions.Item>
          </Descriptions>
        )}
      </Card>

      <Card title="Sahifalar">
        {pageRoutes
          .filter((r) => !r.path.includes(':'))
          .map((r) => (
            <div key={r.path}>
              <Link to={r.path}>{r.title}</Link>{' '}
              <Typography.Text type="secondary">
                {r.path} · {r.task}
              </Typography.Text>
            </div>
          ))}
      </Card>
    </>
  );
}
