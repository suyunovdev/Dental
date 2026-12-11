import { useState } from 'react';
import { Button, Card, Col, Result, Row, Skeleton, Statistic, Table, Tag } from 'antd';
import axios from 'axios';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import { usePatientBalance } from '@/api/payments';
import { useAuth } from '@/auth/useAuth';
import { ErrorState, MoneyText } from '@/components';
import { useTone } from '@/lib/useTone';
import { PayModal } from './PayModal';

/** Bemor balansi (T-50, 6-band): bemor kartasidagi "Balans" tabi. To'lov tugmasi — CASHIER, ADMIN */
export function PatientBalance({ patientId }: { patientId: number }) {
  const { user } = useAuth();
  const tone = useTone();
  const canPay = !!user?.roles.some((r) => r === 'CASHIER' || r === 'ADMIN');
  const balance = usePatientBalance(patientId);
  const [payFor, setPayFor] = useState<number | null>(null);

  if (balance.isPending) return <Skeleton active paragraph={{ rows: 4 }} />;
  if (balance.isError) {
    if (axios.isAxiosError(balance.error) && balance.error.response?.status === 403) {
      return <Result status="403" title="Bu ma'lumotni ko'rishga ruxsatingiz yo'q" />;
    }
    return (
      <ErrorState message={getErrorMessage(balance.error)} onRetry={() => balance.refetch()} />
    );
  }
  const b = balance.data;

  return (
    <>
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title="Hisoblangan" value={b.totalBilled} suffix="so'm" groupSeparator=" " />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title="To'langan" value={b.totalPaid} suffix="so'm" groupSeparator=" " />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Qarz"
              value={b.debt}
              suffix="so'm"
              groupSeparator=" "
              valueStyle={{ color: tone.text(b.debt > 0 ? '#B91C1C' : '#15803D'), fontWeight: 600 }}
            />
          </Card>
        </Col>
      </Row>
      <Table
        rowKey="visitId"
        size="small"
        dataSource={b.visits}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: "Yakunlangan tashrif yo'q" }}
        scroll={{ x: 560 }}
        columns={[
          {
            title: 'Sana',
            dataIndex: 'completedAt',
            render: (v: string) => dayjs(v).format('DD.MM.YYYY'),
          },
          { title: 'Shifokor', dataIndex: ['doctor', 'fullName'] },
          {
            title: 'Jami',
            dataIndex: 'total',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} />,
          },
          {
            title: "To'langan",
            dataIndex: 'paid',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} />,
          },
          {
            title: 'Qarz',
            dataIndex: 'debt',
            align: 'right',
            render: (n: number) =>
              n > 0 ? <MoneyText amount={n} bold /> : <Tag color="success">To'langan</Tag>,
          },
          ...(canPay
            ? [
                {
                  key: 'pay',
                  width: 110,
                  render: (_: unknown, v: { visitId: number; debt: number }) =>
                    v.debt > 0 ? (
                      <Button size="small" type="primary" onClick={() => setPayFor(v.visitId)}>
                        To'lash
                      </Button>
                    ) : null,
                },
              ]
            : []),
        ]}
      />
      {canPay && <PayModal visitId={payFor} onClose={() => setPayFor(null)} />}
    </>
  );
}
