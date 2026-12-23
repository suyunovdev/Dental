import { useMemo, useState } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Flex,
  Input,
  Row,
  Select,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { PrinterOutlined, RollbackOutlined } from '@ant-design/icons';
import { formatPhone } from '@/lib/format';
import { Link, useSearchParams } from 'react-router';
import type { Dayjs } from 'dayjs';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import {
  fetchReceipt,
  usePayments,
  useUnpaidVisits,
  type Payment,
  type PaymentMethod,
  type UnpaidVisit,
} from '@/api/payments';
import { useAuth } from '@/auth/useAuth';
import { ErrorState, MoneyText, PageHeader } from '@/components';
import { PayModal } from '@/features/payments/PayModal';
import { RefundModal } from '@/features/payments/RefundModal';
import { DebtorsTable } from '@/features/reports/DebtorsTable';
import { printReceipt } from '@/features/payments/receipt';
import { PAYMENT_METHOD_MAP } from '@/lib/labels';
import { useTone } from '@/lib/useTone';

/** /cashier (T-50): to'lanmaganlar va kassa jurnali. Qaytarish — faqat ADMIN */
export default function CashierPage() {
  const [params, setParams] = useSearchParams();
  const tab = ['payments', 'debtors'].includes(params.get('tab') ?? '')
    ? params.get('tab')!
    : 'unpaid';
  const [payFor, setPayFor] = useState<number | null>(null);

  return (
    <>
      <PageHeader title="Kassa" description="To'lov qabul qilish, chek va kassa jurnali" />
      <Card size="small">
        <Tabs
          activeKey={tab}
          onChange={(k) => setParams(k === 'unpaid' ? {} : { tab: k }, { replace: true })}
          destroyOnHidden
          items={[
            { key: 'unpaid', label: "To'lanmaganlar", children: <UnpaidTab onPay={setPayFor} /> },
            { key: 'payments', label: "To'lovlar jurnali", children: <PaymentsTab /> },
            { key: 'debtors', label: 'Qarzdorlar', children: <DebtorsTable /> },
          ]}
        />
      </Card>
      <PayModal visitId={payFor} onClose={() => setPayFor(null)} />
    </>
  );
}

function UnpaidTab({ onPay }: { onPay: (visitId: number) => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const q = useUnpaidVisits({ search: search.trim() || undefined, page, pageSize });

  if (q.isError)
    return <ErrorState message={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  return (
    <Flex vertical gap={12}>
      <Input.Search
        allowClear
        placeholder="Bemor F.I.Sh. yoki telefoni"
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        style={{ maxWidth: 360 }}
      />
      <Table<UnpaidVisit>
        rowKey="visitId"
        size="small"
        loading={q.isFetching}
        dataSource={q.data?.items ?? []}
        locale={{ emptyText: "To'lanmagan tashrif yo'q" }}
        scroll={{ x: 760 }}
        pagination={{
          current: page,
          pageSize,
          total: q.data?.total ?? 0,
          onChange: setPage,
          hideOnSinglePage: true,
        }}
        columns={[
          {
            title: 'Sana',
            dataIndex: 'completedAt',
            render: (v: string) => dayjs(v).format('DD.MM.YYYY HH:mm'),
          },
          {
            title: 'Bemor',
            dataIndex: ['patient', 'fullName'],
            render: (n: string, v) => (
              <>
                <Link to={`/patients/${v.patient.id}?tab=balance`}>{n}</Link>
                <div>
                  <Typography.Text type="secondary">{formatPhone(v.patient.phone)}</Typography.Text>
                </div>
              </>
            ),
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
            render: (n: number) => <MoneyText amount={n} bold />,
          },
          {
            key: 'pay',
            width: 100,
            render: (_: unknown, v) => (
              <Button type="primary" size="small" onClick={() => onPay(v.visitId)}>
                To'lash
              </Button>
            ),
          },
        ]}
      />
    </Flex>
  );
}

function PaymentsTab() {
  const tone = useTone();
  const { message } = App.useApp();
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes('ADMIN');
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [
    dayjs().startOf('day'),
    dayjs().endOf('day'),
  ]);
  const [method, setMethod] = useState<PaymentMethod | undefined>();
  const [page, setPage] = useState(1);
  const [refundFor, setRefundFor] = useState<Payment | null>(null);
  const [printingId, setPrintingId] = useState<number | null>(null);
  const pageSize = 20;
  const params = useMemo(
    () => ({
      from: range[0].startOf('day').toISOString(),
      to: range[1].endOf('day').add(1, 'millisecond').toISOString(),
      method,
      page,
      pageSize,
    }),
    [range, method, page],
  );
  const q = usePayments(params);

  const print = async (id: number) => {
    setPrintingId(id);
    try {
      printReceipt(await fetchReceipt(id));
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setPrintingId(null);
    }
  };

  if (q.isError)
    return <ErrorState message={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  const t = q.data?.totals;
  const stat = (title: string, value: number | undefined, color?: string) => (
    <Col xs={12} md={8} xl={4}>
      <Card size="small">
        <Statistic
          title={title}
          value={value ?? 0}
          suffix="so'm"
          groupSeparator=" "
          valueStyle={{ fontSize: 18, color }}
          loading={q.isPending}
        />
      </Card>
    </Col>
  );

  return (
    <Flex vertical gap={12}>
      <Flex gap={8} wrap>
        <DatePicker.RangePicker
          value={range}
          allowClear={false}
          format="DD.MM.YYYY"
          onChange={(v) => {
            if (v?.[0] && v[1]) {
              setRange([v[0], v[1]]);
              setPage(1);
            }
          }}
          presets={[
            { label: 'Bugun', value: [dayjs().startOf('day'), dayjs().endOf('day')] },
            {
              label: 'Kecha',
              value: [
                dayjs().subtract(1, 'day').startOf('day'),
                dayjs().subtract(1, 'day').endOf('day'),
              ],
            },
            { label: 'Bu hafta', value: [dayjs().startOf('week'), dayjs().endOf('day')] },
            { label: 'Bu oy', value: [dayjs().startOf('month'), dayjs().endOf('day')] },
          ]}
        />
        <Select
          allowClear
          placeholder="Hamma usullar"
          value={method}
          onChange={(v) => {
            setMethod(v);
            setPage(1);
          }}
          style={{ width: 220 }}
          options={(['CASH', 'CARD', 'TRANSFER'] as PaymentMethod[]).map((m) => ({
            value: m,
            label: PAYMENT_METHOD_MAP[m].label,
          }))}
        />
      </Flex>
      <Row gutter={[12, 12]}>
        {stat('Naqd', t?.cash)}
        {stat('Karta', t?.card)}
        {stat("O'tkazma", t?.transfer)}
        {stat('Qaytarilgan', t?.refunds, t?.refunds ? tone.text('#B91C1C') : undefined)}
        {stat('Sof tushum', t?.net, tone.text('#15803D'))}
      </Row>
      <Table<Payment>
        rowKey="id"
        size="small"
        loading={q.isFetching}
        dataSource={q.data?.items ?? []}
        locale={{ emptyText: "Bu davrda to'lov yo'q" }}
        scroll={{ x: 820 }}
        pagination={{
          current: page,
          pageSize,
          total: q.data?.total ?? 0,
          onChange: setPage,
          hideOnSinglePage: true,
        }}
        columns={[
          {
            title: '№',
            dataIndex: 'id',
            width: 80,
            render: (id: number) => String(id).padStart(6, '0'),
          },
          {
            title: 'Vaqt',
            dataIndex: 'createdAt',
            render: (v: string) => dayjs(v).format('DD.MM HH:mm'),
          },
          {
            title: 'Bemor',
            dataIndex: ['patient', 'fullName'],
            render: (n: string, p) => <Link to={`/patients/${p.patient.id}?tab=balance`}>{n}</Link>,
          },
          {
            title: 'Turi',
            dataIndex: 'type',
            render: (type: Payment['type'], p) =>
              type === 'REFUND' ? (
                <Tag color="error" title={p.reason ?? undefined}>
                  Qaytarish
                </Tag>
              ) : (
                <Tag color="success">To'lov</Tag>
              ),
          },
          {
            title: 'Usul',
            dataIndex: 'method',
            render: (m: PaymentMethod) => PAYMENT_METHOD_MAP[m].label,
          },
          {
            title: 'Summa',
            dataIndex: 'amount',
            align: 'right',
            render: (n: number, p) => <MoneyText amount={p.type === 'REFUND' ? -n : n} bold />,
          },
          { title: 'Kassir', dataIndex: ['cashier', 'fullName'] },
          {
            key: 'act',
            width: 110,
            render: (_: unknown, p) => (
              <Flex gap={4}>
                <Button
                  size="small"
                  icon={<PrinterOutlined />}
                  aria-label="Chekni chop etish"
                  loading={printingId === p.id}
                  onClick={() => print(p.id)}
                />
                {isAdmin && p.type === 'PAYMENT' && p.refundedAmount < p.amount && (
                  <Button
                    size="small"
                    danger
                    icon={<RollbackOutlined />}
                    aria-label="Qaytarish"
                    onClick={() => setRefundFor(p)}
                  />
                )}
              </Flex>
            ),
          },
        ]}
      />
      <RefundModal payment={refundFor} onClose={() => setRefundFor(null)} />
    </Flex>
  );
}
