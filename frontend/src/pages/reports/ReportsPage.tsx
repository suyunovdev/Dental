import { useState } from 'react';
import {
  App,
  Button,
  Card,
  DatePicker,
  Flex,
  Table,
  Tabs,
  Tooltip as AntTooltip,
  Typography,
} from 'antd';
import { DownloadOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useSearchParams } from 'react-router';
import type { Dayjs } from 'dayjs';
import dayjs from '@/lib/dayjs';
import { downloadFile, getErrorMessage } from '@/api/client';
import {
  useDailyRevenue,
  useDoctorsReport,
  type DailyRevenueRow,
  type DoctorReportRow,
} from '@/api/reports';
import { useAuth } from '@/auth/useAuth';
import { EmptyState, ErrorState, MoneyText, PageHeader } from '@/components';
import { DebtorsTable } from '@/features/reports/DebtorsTable';
import { fullMoney, shortMoney } from '@/features/reports/money';
import { useChartTheme } from '@/features/reports/useChartTheme';

type Range = [Dayjs, Dayjs];
const day = (d: Dayjs) => d.format('YYYY-MM-DD');
const PRESETS: { label: string; value: Range }[] = [
  { label: 'Bu hafta', value: [dayjs().startOf('week'), dayjs()] },
  { label: 'Bu oy', value: [dayjs().startOf('month'), dayjs()] },
  {
    label: "O'tgan oy",
    value: [
      dayjs().subtract(1, 'month').startOf('month'),
      dayjs().subtract(1, 'month').endOf('month'),
    ],
  },
  { label: 'Oxirgi 30 kun', value: [dayjs().subtract(29, 'day'), dayjs()] },
];

/** /reports (T-51, 2-band). CASHIER faqat "Qarzdorlar" tabini ko'radi */
export default function ReportsPage() {
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes('ADMIN');
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState<Range>(() => [dayjs().startOf('month'), dayjs()]);

  const picker = (
    <DatePicker.RangePicker
      value={range}
      allowClear={false}
      format="DD.MM.YYYY"
      presets={PRESETS}
      disabledDate={(d) => d.isAfter(dayjs(), 'day')}
      onChange={(v) => v?.[0] && v[1] && setRange([v[0], v[1]])}
    />
  );
  const tabs = isAdmin
    ? [
        {
          key: 'daily',
          label: 'Kunlik tushum',
          children: <DailyTab range={range} picker={picker} />,
        },
        {
          key: 'doctors',
          label: 'Shifokorlar',
          children: <DoctorsTab range={range} picker={picker} />,
        },
        { key: 'debtors', label: 'Qarzdorlar', children: <DebtorsTable /> },
      ]
    : [{ key: 'debtors', label: 'Qarzdorlar', children: <DebtorsTable /> }];
  const active = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab')! : tabs[0].key;

  return (
    <>
      <PageHeader title="Hisobotlar" description="Tushum, shifokorlar ulushi va qarzdorlar" />
      <Card size="small">
        <Tabs
          activeKey={active}
          items={tabs}
          destroyOnHidden
          onChange={(k) => setParams({ tab: k }, { replace: true })}
        />
      </Card>
    </>
  );
}

function ExcelButton({ url, params }: { url: string; params: Record<string, unknown> }) {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  return (
    <Button
      icon={<DownloadOutlined />}
      loading={loading}
      onClick={async () => {
        setLoading(true);
        try {
          await downloadFile(url, { ...params, format: 'xlsx' });
        } catch (e) {
          message.error(getErrorMessage(e));
        } finally {
          setLoading(false);
        }
      }}
    >
      Excel
    </Button>
  );
}

function DailyTab({ range, picker }: { range: Range; picker: React.ReactNode }) {
  const chart = useChartTheme();
  const from = day(range[0]);
  const to = day(range[1]);
  const q = useDailyRevenue(from, to);
  if (q.isError)
    return <ErrorState message={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  const rows = q.data ?? [];
  const sum = (k: keyof Omit<DailyRevenueRow, 'date'>) => rows.reduce((s, r) => s + r[k], 0);
  const empty = !q.isPending && rows.every((r) => r.paymentsCount === 0 && r.refunds === 0);

  return (
    <Flex vertical gap={12}>
      <Flex justify="space-between" gap={8} wrap>
        {picker}
        <ExcelButton url="/reports/daily-revenue" params={{ from, to }} />
      </Flex>
      {empty ? (
        <EmptyState title="Bu davrda to'lov yo'q" description="Boshqa davrni tanlang" />
      ) : (
        <>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={rows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chart.grid} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d: string) => dayjs(d).format('DD.MM')}
                  fontSize={12}
                  tick={chart.tick}
                  stroke={chart.axis}
                />
                <YAxis
                  tickFormatter={shortMoney}
                  fontSize={12}
                  tick={chart.tick}
                  stroke={chart.axis}
                  width={64}
                />
                <Tooltip
                  {...chart.tooltip}
                  formatter={(v, name) => [fullMoney(Number(v)), String(name)]}
                  labelFormatter={(d) => dayjs(String(d)).format('D MMMM, dddd')}
                />
                <Bar dataKey="cash" name="Naqd" stackId="a" fill={chart.methods.cash} />
                <Bar dataKey="card" name="Karta" stackId="a" fill={chart.methods.card} />
                <Bar dataKey="transfer" name="O'tkazma" stackId="a" fill={chart.methods.transfer} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Table<DailyRevenueRow>
            rowKey="date"
            size="small"
            loading={q.isFetching}
            dataSource={rows}
            pagination={false}
            scroll={{ x: 'max-content', y: 420 }}
            columns={[
              {
                title: 'Sana',
                dataIndex: 'date',
                render: (d: string) => dayjs(d).format('DD.MM.YYYY, dd'),
              },
              {
                title: 'Naqd',
                dataIndex: 'cash',
                align: 'right',
                render: (n: number) => <MoneyText amount={n} />,
              },
              {
                title: 'Karta',
                dataIndex: 'card',
                align: 'right',
                render: (n: number) => <MoneyText amount={n} />,
              },
              {
                title: "O'tkazma",
                dataIndex: 'transfer',
                align: 'right',
                render: (n: number) => <MoneyText amount={n} />,
              },
              {
                title: 'Qaytarilgan',
                dataIndex: 'refunds',
                align: 'right',
                render: (n: number) => (n ? <MoneyText amount={-n} /> : '—'),
              },
              {
                title: 'Sof tushum',
                dataIndex: 'net',
                align: 'right',
                render: (n: number) => <MoneyText amount={n} bold />,
              },
              { title: "To'lovlar", dataIndex: 'paymentsCount', align: 'right' },
            ]}
            summary={() => (
              <Table.Summary fixed>
                <Table.Summary.Row style={{ fontWeight: 600 }}>
                  <Table.Summary.Cell index={0}>Jami</Table.Summary.Cell>
                  <Table.Summary.Cell index={1} align="right">
                    <MoneyText amount={sum('cash')} />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={2} align="right">
                    <MoneyText amount={sum('card')} />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="right">
                    <MoneyText amount={sum('transfer')} />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} align="right">
                    <MoneyText amount={-sum('refunds')} />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} align="right">
                    <MoneyText amount={sum('net')} bold />
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} align="right">
                    {sum('paymentsCount')}
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              </Table.Summary>
            )}
          />
        </>
      )}
    </Flex>
  );
}

const hint = (title: string, text: string) => (
  <AntTooltip title={text}>
    <span>
      {title} <QuestionCircleOutlined style={{ color: 'var(--ant-color-text-tertiary)' }} />
    </span>
  </AntTooltip>
);

function DoctorsTab({ range, picker }: { range: Range; picker: React.ReactNode }) {
  const from = day(range[0]);
  const to = day(range[1]);
  const q = useDoctorsReport(from, to);
  if (q.isError)
    return <ErrorState message={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  const rows = q.data ?? [];
  const sum = (k: 'visitsCount' | 'billed' | 'billedShare' | 'collected' | 'collectedShare') =>
    rows.reduce((s, r) => s + r[k], 0);

  return (
    <Flex vertical gap={12}>
      <Flex justify="space-between" gap={8} wrap>
        {picker}
        <ExcelButton url="/reports/doctors" params={{ from, to }} />
      </Flex>
      <Typography.Text type="secondary">
        Ulush tashrif yakunlangan paytdagi shifokor foizi bilan hisoblanadi — foiz keyin o'zgarsa,
        eski tashriflar o'zgarmaydi.
      </Typography.Text>
      <Table<DoctorReportRow>
        rowKey={(r) => r.doctor.id}
        size="small"
        loading={q.isFetching}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: 'Shifokor', dataIndex: ['doctor', 'fullName'] },
          {
            title: hint('Tashriflar', 'Davrda yakunlangan tashriflar soni'),
            dataIndex: 'visitsCount',
            align: 'right',
          },
          {
            title: hint(
              'Hisoblangan summa',
              'Davrda yakunlangan tashriflar jami (chegirmadan keyin)',
            ),
            dataIndex: 'billed',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} />,
          },
          {
            title: hint(
              'Ulush (hisoblangan)',
              'Har tashrif: jami × shifokor foizi ÷ 100, pastga yaxlitlab',
            ),
            dataIndex: 'billedShare',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} bold />,
          },
          {
            title: hint(
              'Tushgan summa',
              "Davrda shu shifokor tashriflariga tushgan sof to'lovlar (to'lov − qaytarish)",
            ),
            dataIndex: 'collected',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} />,
          },
          {
            title: hint(
              'Ulush (tushgan)',
              "Har to'lov: summa × tashrif foizi ÷ 100, pastga yaxlitlab; qaytarish ayiriladi",
            ),
            dataIndex: 'collectedShare',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} bold />,
          },
        ]}
        summary={() =>
          rows.length > 0 && (
            <Table.Summary.Row style={{ fontWeight: 600 }}>
              <Table.Summary.Cell index={0}>Jami</Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right">
                {sum('visitsCount')}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={2} align="right">
                <MoneyText amount={sum('billed')} />
              </Table.Summary.Cell>
              <Table.Summary.Cell index={3} align="right">
                <MoneyText amount={sum('billedShare')} />
              </Table.Summary.Cell>
              <Table.Summary.Cell index={4} align="right">
                <MoneyText amount={sum('collected')} />
              </Table.Summary.Cell>
              <Table.Summary.Cell index={5} align="right">
                <MoneyText amount={sum('collectedShare')} />
              </Table.Summary.Cell>
            </Table.Summary.Row>
          )
        }
      />
    </Flex>
  );
}
