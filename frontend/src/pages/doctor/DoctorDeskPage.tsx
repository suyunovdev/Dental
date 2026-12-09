import { useMemo } from 'react';
import { App, Button, Card, Empty, Flex, List, Skeleton, Typography } from 'antd';
import { useNavigate } from 'react-router';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import { appointmentErrorMessage, useAppointments, type Appointment } from '@/api/appointments';
import { useStartVisit } from '@/api/visits';
import { useAuth } from '@/auth/useAuth';
import { ErrorState, PageHeader, StatusTag } from '@/components';
import { useTone } from '@/lib/useTone';

const time = (iso: string) => dayjs(iso).format('HH:mm');

/** /doctor (T-43): bugungi qabullar, "Keldi" tepada, "Qabulni boshlash" */
export default function DoctorDeskPage() {
  const tone = useTone();
  const { user } = useAuth();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const range = useMemo(
    () => ({
      from: dayjs().startOf('day').toISOString(),
      to: dayjs().endOf('day').toISOString(),
      doctorId: user?.id,
    }),
    [user?.id],
  );
  const appointments = useAppointments(range, 30_000);
  const start = useStartVisit();

  const list = useMemo(
    () =>
      [...(appointments.data ?? [])]
        .filter((a) => a.status !== 'CANCELLED')
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [appointments.data],
  );
  const waiting = list.filter((a) => a.status === 'ARRIVED');

  const open = async (a: Appointment) => {
    if (a.visitId) {
      navigate(`/visits/${a.visitId}`);
      return;
    }
    try {
      const visit = await start.mutateAsync(a.id);
      navigate(`/visits/${visit.id}`);
    } catch (e) {
      message.error(appointmentErrorMessage(e));
    }
  };

  const action = (a: Appointment) => {
    if (a.status === 'IN_PROGRESS')
      return (
        <Button type="primary" onClick={() => open(a)}>
          Davom ettirish
        </Button>
      );
    if (a.status === 'COMPLETED' && a.visitId)
      return <Button onClick={() => navigate(`/visits/${a.visitId}`)}>Ko'rish</Button>;
    if (a.status === 'ARRIVED' || a.status === 'SCHEDULED')
      return (
        <Button
          type={a.status === 'ARRIVED' ? 'primary' : 'default'}
          loading={start.isPending && start.variables === a.id}
          onClick={() => open(a)}
        >
          Qabulni boshlash
        </Button>
      );
    return null;
  };

  return (
    <>
      <PageHeader title="Shifokor ish stoli" description={dayjs().format('D MMMM, dddd')} />
      {appointments.isError ? (
        <ErrorState
          message={getErrorMessage(appointments.error)}
          onRetry={() => appointments.refetch()}
        />
      ) : appointments.isPending ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <Flex vertical gap={16}>
          <Card
            title={
              <span style={{ color: tone.text('#B45309') }}>
                Keldi (kutmoqda) · {waiting.length}
              </span>
            }
            size="small"
          >
            {waiting.length ? (
              <Flex gap={12} wrap>
                {waiting.map((a) => (
                  <Card
                    key={a.id}
                    size="small"
                    style={{ minWidth: 240, borderLeft: `4px solid ${tone.line('#B45309')}` }}
                  >
                    <Typography.Text strong>{a.patient.fullName}</Typography.Text>
                    <div>
                      <Typography.Text type="secondary">
                        {time(a.startAt)}–{time(a.endAt)}
                        {a.arrivedAt &&
                          ` · kutmoqda ${dayjs().diff(dayjs(a.arrivedAt), 'minute')} daq`}
                      </Typography.Text>
                    </div>
                    <div style={{ marginTop: 8 }}>{action(a)}</div>
                  </Card>
                ))}
              </Flex>
            ) : (
              <Typography.Text type="secondary">Hozir kutayotgan bemor yo'q</Typography.Text>
            )}
          </Card>
          <Card title="Bugungi qabullar" size="small">
            {list.length ? (
              <List
                dataSource={list}
                renderItem={(a) => (
                  <List.Item actions={[action(a)].filter(Boolean)}>
                    <List.Item.Meta
                      title={
                        <Flex gap={8} align="center" wrap>
                          <Typography.Text style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {time(a.startAt)}–{time(a.endAt)}
                          </Typography.Text>
                          <Typography.Text strong>{a.patient.fullName}</Typography.Text>
                          <StatusTag type="appointment" value={a.status} />
                        </Flex>
                      }
                      description={[a.chair?.name, a.note].filter(Boolean).join(' · ') || undefined}
                    />
                  </List.Item>
                )}
              />
            ) : (
              <Empty description="Bugun qabul yo'q" />
            )}
          </Card>
        </Flex>
      )}
    </>
  );
}
