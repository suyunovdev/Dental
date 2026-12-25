import { useMemo, useState } from 'react';
import {
  Badge,
  Card,
  Col,
  DatePicker,
  Empty,
  Flex,
  Row,
  Skeleton,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Dayjs } from 'dayjs';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import { useAppointments, type Appointment } from '@/api/appointments';
import { useDailyRevenue, useSummary } from '@/api/reports';
import { ErrorState, PageHeader } from '@/components';
import { fullMoney, shortMoney } from '@/features/reports/money';
import { useChartTheme } from '@/features/reports/useChartTheme';
import { APPOINTMENT_STATUS_MAP } from '@/lib/labels';
import { useTone } from '@/lib/useTone';

const day = (d: Dayjs) => d.format('YYYY-MM-DD');
const STATUSES = [
  'SCHEDULED',
  'ARRIVED',
  'IN_PROGRESS',
  'COMPLETED',
  'NO_SHOW',
  'CANCELLED',
] as const;

/** Bir qatordagi KPI kartalar bir xil balandlikda (Col cho'ziladi, karta uni to'ldiradi) */
const KPI_CARD = { height: '100%' } as const;

/** /dashboard (T-51, 1-band): rahbar kunlik tushumni bir qarashda ko'radi */
export default function DashboardPage() {
  const tone = useTone();
  const chart = useChartTheme();
  const [date, setDate] = useState<Dayjs>(() => dayjs());
  const summary = useSummary(day(date));
  const chartFrom = day(date.subtract(29, 'day'));
  const revenue = useDailyRevenue(chartFrom, day(date));
  const range = useMemo(
    () => ({ from: date.startOf('day').toISOString(), to: date.endOf('day').toISOString() }),
    [date],
  );
  const appointments = useAppointments(range, 60_000);

  const byDoctor = useMemo(() => {
    const map = new Map<number, { doctor: Appointment['doctor']; items: Appointment[] }>();
    for (const a of appointments.data ?? []) {
      const e = map.get(a.doctor.id) ?? { doctor: a.doctor, items: [] };
      e.items.push(a);
      map.set(a.doctor.id, e);
    }
    return [...map.values()].sort((a, b) => b.items.length - a.items.length);
  }, [appointments.data]);

  const s = summary.data;
  const isToday = date.isSame(dayjs(), 'day');

  return (
    <>
      <PageHeader
        title="Bosh sahifa"
        description={
          isToday
            ? `Bugun, ${date.format('D MMMM')} · har daqiqada yangilanadi`
            : date.format('D MMMM YYYY, dddd')
        }
        extra={
          <DatePicker
            value={date}
            allowClear={false}
            format="DD.MM.YYYY"
            disabledDate={(d) => d.isAfter(dayjs(), 'day')}
            onChange={(d) => d && setDate(d)}
          />
        }
      />
      {summary.isError ? (
        <ErrorState message={getErrorMessage(summary.error)} onRetry={() => summary.refetch()} />
      ) : (
        <Flex vertical gap={16}>
          <Row gutter={[12, 12]}>
            <Col xs={24} md={12} lg={{ span: 12, order: 1 }} xl={{ span: 8, order: 1 }}>
              <Card
                size="small"
                style={{ ...KPI_CARD, background: '#0F766E', borderColor: '#0F766E' }}
              >
                <Statistic
                  title={<span style={{ color: '#CCFBF1' }}>Sof tushum</span>}
                  value={s?.revenue.net ?? 0}
                  suffix="so'm"
                  groupSeparator=" "
                  loading={summary.isPending}
                  valueStyle={{ color: '#fff', fontSize: 30, fontWeight: 600 }}
                />
                {s && (
                  // Har summa bitta bo'lak: qator faqat summalar orasida bo'linadi, summa ichida emas
                  <Flex wrap gap="2px 16px" style={{ marginTop: 4 }}>
                    {(
                      [
                        ['Naqd', s.revenue.cash],
                        ['Karta', s.revenue.card],
                        ["O'tkazma", s.revenue.transfer],
                        ...(s.revenue.refunds > 0 ? [['Qaytarilgan', s.revenue.refunds]] : []),
                      ] as [string, number][]
                    ).map(([label, amount]) => (
                      <Typography.Text
                        key={label}
                        style={{ color: '#CCFBF1', whiteSpace: 'nowrap' }}
                      >
                        {label} <span style={{ color: '#fff' }}>{fullMoney(amount)}</span>
                      </Typography.Text>
                    ))}
                  </Flex>
                )}
              </Card>
            </Col>
            {/* T-73: xl'da 5 ulush — "Yakunlangan tashriflar" sarlavhasi bir qatorga sig'adi */}
            <Col xs={12} md={6} lg={{ span: 12, order: 3 }} xl={{ span: 5, order: 2 }}>
              <Card size="small" style={KPI_CARD}>
                <Statistic
                  title="Yakunlangan tashriflar"
                  value={s?.visitsCompleted ?? 0}
                  loading={summary.isPending}
                />
              </Card>
            </Col>
            <Col xs={12} md={6} lg={{ span: 12, order: 4 }} xl={{ span: 5, order: 3 }}>
              <Card size="small" style={KPI_CARD}>
                <Statistic
                  title="Yangi bemorlar"
                  value={s?.newPatients ?? 0}
                  loading={summary.isPending}
                />
              </Card>
            </Col>
            <Col xs={24} md={12} lg={{ span: 12, order: 2 }} xl={{ span: 6, order: 4 }}>
              <Card size="small" style={KPI_CARD}>
                <Statistic
                  title="Umumiy qarz (hozir)"
                  value={s?.totalDebt ?? 0}
                  suffix="so'm"
                  groupSeparator=" "
                  loading={summary.isPending}
                  valueStyle={{ color: s?.totalDebt ? tone.text('#B91C1C') : undefined }}
                />
              </Card>
            </Col>
          </Row>

          <Card size="small" title={`Qabullar holati · jami ${s?.appointments.total ?? 0}`}>
            {summary.isPending ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Flex gap={8} wrap>
                {STATUSES.map((k) => (
                  <Tag
                    key={k}
                    style={{
                      fontSize: 14,
                      padding: '4px 10px',
                      ...tone.status(APPOINTMENT_STATUS_MAP[k]),
                    }}
                  >
                    {APPOINTMENT_STATUS_MAP[k].label}: <b>{s?.appointments[k] ?? 0}</b>
                  </Tag>
                ))}
              </Flex>
            )}
          </Card>

          <Card size="small" title="Oxirgi 30 kun tushumi (usullar bo'yicha)">
            {revenue.isError ? (
              <ErrorState
                message={getErrorMessage(revenue.error)}
                onRetry={() => revenue.refetch()}
              />
            ) : revenue.isPending ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (revenue.data ?? []).every((r) => r.net === 0 && r.refunds === 0) ? (
              <Empty description="Bu davrda to'lov yo'q" />
            ) : (
              <div style={{ width: '100%', height: 300 }}>
                <ResponsiveContainer>
                  <BarChart data={revenue.data} margin={{ left: 8, right: 8 }}>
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
                    <Legend />
                    <Bar dataKey="cash" name="Naqd" stackId="a" fill={chart.methods.cash} />
                    <Bar dataKey="card" name="Karta" stackId="a" fill={chart.methods.card} />
                    <Bar
                      dataKey="transfer"
                      name="O'tkazma"
                      stackId="a"
                      fill={chart.methods.transfer}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card
            size="small"
            title={
              isToday ? "Bugungi qabullar shifokorlar bo'yicha" : "Qabullar shifokorlar bo'yicha"
            }
          >
            {appointments.isError ? (
              <ErrorState
                message={getErrorMessage(appointments.error)}
                onRetry={() => appointments.refetch()}
              />
            ) : (
              <Table
                rowKey={(r) => r.doctor.id}
                size="small"
                loading={appointments.isPending}
                pagination={false}
                dataSource={byDoctor}
                locale={{ emptyText: "Qabul yo'q" }}
                scroll={{ x: 'max-content' }}
                columns={[
                  {
                    title: 'Shifokor',
                    render: (_: unknown, r) => (
                      <Badge
                        color={tone.line(r.doctor.color ?? '#0369A1')}
                        text={r.doctor.fullName}
                      />
                    ),
                  },
                  {
                    title: 'Jami',
                    render: (_: unknown, r) =>
                      r.items.filter((a) => a.status !== 'CANCELLED').length,
                    align: 'right',
                  },
                  ...STATUSES.filter((k) => k !== 'SCHEDULED').map((k) => ({
                    title: APPOINTMENT_STATUS_MAP[k].label,
                    align: 'right' as const,
                    render: (_: unknown, r: { items: Appointment[] }) =>
                      r.items.filter((a) => a.status === k).length || '—',
                  })),
                ]}
              />
            )}
          </Card>
        </Flex>
      )}
    </>
  );
}
