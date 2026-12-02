import { Badge, Tooltip } from 'antd';
import { getErrorMessage } from '@/api/client';
import { useHealth } from '@/api/health';

/** Server va baza holati. useHealth() — query hook namunasi (frontend/README.md). */
export default function HealthBadge({ compact = false }: { compact?: boolean }) {
  const health = useHealth();

  const ok = health.data?.status === 'ok' && health.data?.db === 'ok';
  const status = health.isPending ? 'processing' : ok ? 'success' : 'error';
  const text = health.isPending
    ? 'Tekshirilmoqda'
    : health.isError
      ? getErrorMessage(health.error)
      : ok
        ? 'Server ishlayapti'
        : 'Baza bilan muammo';

  return (
    <Tooltip title={health.data ? `Versiya: ${health.data.version}` : text} placement="right">
      <Badge status={status} text={compact ? undefined : text} />
    </Tooltip>
  );
}
