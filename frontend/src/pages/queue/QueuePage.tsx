import { useEffect, useMemo, useState } from 'react';
import {
  App,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Input,
  Modal,
  Row,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { Link } from 'react-router';
import dayjs, { CLINIC_TZ } from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import {
  appointmentErrorMessage,
  useAppointments,
  useChangeAppointmentStatus,
  type Appointment,
  type AppointmentStatus,
} from '@/api/appointments';
import { useDoctors } from '@/api/users';
import { ErrorState, PageHeader } from '@/components';
import { formatPhone } from '@/lib/format';
import { useTablet } from '@/lib/useTablet';
import { useTone } from '@/lib/useTone';
import AppointmentModal, { type AppointmentDraft } from '@/pages/calendar/AppointmentModal';

interface Column {
  key: string;
  title: string;
  statuses: AppointmentStatus[];
  color: string;
}

/** T-33: ustunlar (docs/dizayn/ekranlar.md, 8-bo'lim) */
const COLUMNS: Column[] = [
  { key: 'scheduled', title: 'Yozilgan', statuses: ['SCHEDULED'], color: '#1D4ED8' },
  { key: 'arrived', title: 'Kutmoqda', statuses: ['ARRIVED'], color: '#B45309' },
  { key: 'progress', title: 'Qabulda', statuses: ['IN_PROGRESS'], color: '#0F766E' },
  { key: 'done', title: 'Yakunlangan', statuses: ['COMPLETED'], color: '#15803D' },
  { key: 'missed', title: 'Kelmadi / Bekor', statuses: ['NO_SHOW', 'CANCELLED'], color: '#4B5563' },
];

/** Kechikayotgan qabul kartasi */
const LATE = { textColor: '#B91C1C', bgColor: '#FEF2F2', borderColor: '#FCA5A5' };

const time = (iso: string) => dayjs(iso).tz(CLINIC_TZ).format('HH:mm');

/** T-53 (#97): kechikishni o'qiladigan qilib yozadi — 45 -> "45 daq", 261 -> "4 soat 21 daq" */
function lateLabel(min: number): string {
  const hours = Math.floor(min / 60);
  const rest = min % 60;
  if (hours === 0) return `${min} daq`;
  return rest ? `${hours} soat ${rest} daq` : `${hours} soat`;
}

/** /queue (T-33): bugungi navbat — bir bosishda status, 30 soniyada yangilanadi */
export default function QueuePage() {
  const { message } = App.useApp();
  const isTablet = useTablet();
  const tone = useTone();
  const actionSize = isTablet ? 'large' : 'small';
  const controlSize = isTablet ? 'large' : 'middle';
  const [doctorId, setDoctorId] = useState<number | undefined>();
  const [draft, setDraft] = useState<AppointmentDraft | null>(null);
  const [cancelFor, setCancelFor] = useState<Appointment | null>(null);
  const [reason, setReason] = useState('');
  const [now, setNow] = useState(() => dayjs());

  // Kutish va kechikish daqiqalari o'z-o'zidan yangilanib tursin
  useEffect(() => {
    const t = setInterval(() => setNow(dayjs()), 30_000);
    return () => clearInterval(t);
  }, []);

  const range = useMemo(
    () => ({
      from: dayjs().tz(CLINIC_TZ).startOf('day').toISOString(),
      to: dayjs().tz(CLINIC_TZ).endOf('day').toISOString(),
      doctorId,
    }),
    [doctorId],
  );
  const appointments = useAppointments(range, 30_000);
  const doctors = useDoctors();
  const change = useChangeAppointmentStatus();

  const byColumn = useMemo(() => {
    const list = [...(appointments.data ?? [])].sort((a, b) => a.startAt.localeCompare(b.startAt));
    return COLUMNS.map((c) => ({ ...c, items: list.filter((a) => c.statuses.includes(a.status)) }));
  }, [appointments.data]);

  const setStatus = async (a: Appointment, status: AppointmentStatus, why?: string) => {
    try {
      await change.mutateAsync({ id: a.id, status, reason: why });
    } catch (e) {
      message.error(appointmentErrorMessage(e));
    }
  };

  const confirmCancel = async () => {
    if (!cancelFor || !reason.trim()) return;
    const a = cancelFor;
    setCancelFor(null);
    await setStatus(a, 'CANCELLED', reason.trim());
    setReason('');
  };

  const lateTone = tone.status(LATE);
  const card = (a: Appointment) => {
    const late = a.status === 'SCHEDULED' && dayjs(a.startAt).isBefore(now);
    const lateMin = late ? now.diff(dayjs(a.startAt), 'minute') : 0;
    const waitMin =
      a.status === 'ARRIVED' && a.arrivedAt ? now.diff(dayjs(a.arrivedAt), 'minute') : null;
    return (
      <Card
        key={a.id}
        size="small"
        style={{
          borderLeft: `4px solid ${tone.line(a.doctor.color ?? '#0369A1')}`,
          ...(late && {
            borderColor: lateTone.borderColor,
            background: lateTone.background,
          }),
        }}
        styles={{ body: { padding: 10 } }}
      >
        <Flex wrap gap={6} align="center">
          <Typography.Text
            strong
            style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
          >
            {time(a.startAt)}–{time(a.endAt)}
          </Typography.Text>
          {late && <Tag color="error">Kechikmoqda {lateLabel(lateMin)}</Tag>}
          {waitMin !== null && (
            <Tag color={waitMin >= 20 ? 'error' : 'warning'}>Kutmoqda {waitMin} daq</Tag>
          )}
          {a.status === 'CANCELLED' && <Tag>Bekor</Tag>}
          {a.status === 'NO_SHOW' && <Tag>Kelmadi</Tag>}
        </Flex>
        <div style={{ marginTop: 4 }}>
          <Link to={`/patients/${a.patient.id}`}>
            <Typography.Text strong>{a.patient.fullName}</Typography.Text>
          </Link>
          <div>
            <Typography.Text type="secondary">{formatPhone(a.patient.phone)}</Typography.Text>
          </div>
        </div>
        <Flex wrap gap={6} align="center" style={{ marginTop: 4 }}>
          <Badge color={tone.line(a.doctor.color ?? '#0369A1')} text={a.doctor.fullName} />
          {a.chair && <Tag style={{ marginInlineEnd: 0 }}>{a.chair.name}</Tag>}
        </Flex>
        {a.status === 'CANCELLED' && a.cancelReason && (
          <div>
            <Typography.Text type="secondary">Sabab: {a.cancelReason}</Typography.Text>
          </div>
        )}
        <Flex gap={6} wrap style={{ marginTop: 8 }}>
          {(a.status === 'SCHEDULED' || a.status === 'NO_SHOW') && (
            <Button size={actionSize} type="primary" onClick={() => setStatus(a, 'ARRIVED')}>
              Keldi
            </Button>
          )}
          {late && (
            <Button size={actionSize} onClick={() => setStatus(a, 'NO_SHOW')}>
              Kelmadi
            </Button>
          )}
          {a.status === 'ARRIVED' && (
            <Button size={actionSize} onClick={() => setStatus(a, 'SCHEDULED')}>
              Qaytarish
            </Button>
          )}
          {(a.status === 'SCHEDULED' || a.status === 'ARRIVED') && (
            <Tooltip title="Bekor qilish">
              <Button
                size={actionSize}
                danger
                icon={<CloseOutlined />}
                aria-label="Bekor qilish"
                onClick={() => setCancelFor(a)}
              />
            </Tooltip>
          )}
        </Flex>
      </Card>
    );
  };

  return (
    <>
      <PageHeader
        title="Bugungi navbat"
        description={`${dayjs().format('D MMMM, dddd')} · har 30 soniyada yangilanadi`}
        extra={
          <Space wrap>
            <Select
              allowClear
              size={controlSize}
              placeholder="Hamma shifokorlar"
              value={doctorId}
              onChange={setDoctorId}
              options={(doctors.data ?? []).map((d) => ({ value: d.id, label: d.fullName }))}
              style={{ width: isTablet ? '100%' : 220, minWidth: 200 }}
            />
            <Button
              size={controlSize}
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                const start = dayjs()
                  .add(5 - (dayjs().minute() % 5), 'minute')
                  .second(0)
                  .millisecond(0);
                setDraft({
                  start: start.toDate(),
                  end: start.add(30, 'minute').toDate(),
                  doctorId,
                });
              }}
            >
              Navbatsiz bemor
            </Button>
          </Space>
        }
      />

      {appointments.isError ? (
        <ErrorState
          message={getErrorMessage(appointments.error)}
          onRetry={() => appointments.refetch()}
        />
      ) : appointments.isPending ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (appointments.data ?? []).length === 0 ? (
        <Card>
          <Empty description="Bugun navbatda bemor yo'q" />
        </Card>
      ) : (
        <Row gutter={[12, 12]} wrap>
          {byColumn.map((c) => (
            <Col key={c.key} xs={24} md={12} xl={{ flex: '20%' }}>
              <Card
                size="small"
                title={
                  <Space>
                    <span style={{ color: tone.text(c.color) }}>{c.title}</span>
                    <Tag>{c.items.length}</Tag>
                  </Space>
                }
                styles={{
                  body: { padding: 8, background: 'var(--ant-color-bg-layout)', minHeight: 120 },
                }}
              >
                <Flex vertical gap={8}>
                  {c.items.length ? (
                    c.items.map(card)
                  ) : (
                    <Typography.Text type="secondary" style={{ padding: 8 }}>
                      Hech kim yo'q
                    </Typography.Text>
                  )}
                </Flex>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <AppointmentModal draft={draft} onClose={() => setDraft(null)} />
      <Modal
        open={cancelFor !== null}
        title="Qabulni bekor qilish"
        okText="Bekor qilish"
        okButtonProps={{ danger: true, disabled: !reason.trim() }}
        cancelText="Yopish"
        onOk={confirmCancel}
        onCancel={() => setCancelFor(null)}
        centered
        style={{ maxWidth: 'calc(100vw - 32px)' }}
        destroyOnHidden
      >
        <Typography.Paragraph>
          {cancelFor?.patient.fullName}, {cancelFor && time(cancelFor.startAt)}. Sababni kiriting
          (majburiy):
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          autoFocus
        />
      </Modal>
    </>
  );
}
