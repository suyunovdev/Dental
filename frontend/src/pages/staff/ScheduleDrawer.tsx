import { useState } from 'react';
import { Alert, App, Button, Drawer, Flex, Skeleton, Switch, TimePicker, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import { useDoctorSchedule, useSaveSchedule, WEEKDAYS, type ScheduleDay } from '@/api/schedule';
import type { User } from '@/api/users';
import { ErrorState } from '@/components';

interface Props {
  doctor: User | null;
  onClose: () => void;
}

const DEFAULT_START = '09:00';
const DEFAULT_END = '18:00';

/** T-24 (2-qism): shifokor ish jadvali — 7 kun, 5 daqiqa qadam (api.md 4.3) */
export default function ScheduleDrawer({ doctor, onClose }: Props) {
  const { message } = App.useApp();
  const schedule = useDoctorSchedule(doctor?.id ?? null);
  const save = useSaveSchedule();
  const [draft, setDraft] = useState<ScheduleDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const days = draft ?? schedule.data ?? [];

  const change = (weekday: number, patch: Partial<ScheduleDay>) =>
    setDraft(days.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)));

  const onSave = async () => {
    if (!doctor) return;
    setError(null);
    try {
      await save.mutateAsync({ doctorId: doctor.id, days });
      message.success('Ish jadvali saqlandi');
      setDraft(null);
      onClose();
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const close = () => {
    setDraft(null);
    setError(null);
    onClose();
  };

  return (
    <Drawer
      open={doctor !== null}
      onClose={close}
      title={doctor ? `Ish jadvali — ${doctor.fullName}` : 'Ish jadvali'}
      size={480}
      destroyOnHidden
      footer={
        <Flex justify="end" gap={8}>
          <Button onClick={close}>Bekor qilish</Button>
          <Button
            type="primary"
            loading={save.isPending}
            disabled={!schedule.data}
            onClick={onSave}
          >
            Saqlash
          </Button>
        </Flex>
      }
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      {schedule.isPending ? (
        <Skeleton active paragraph={{ rows: 7 }} />
      ) : schedule.isError ? (
        <ErrorState message={getErrorMessage(schedule.error)} onRetry={() => schedule.refetch()} />
      ) : (
        <Flex vertical gap={12}>
          {days.map((d) => (
            <Flex key={d.weekday} align="center" gap={12} style={{ minHeight: 32 }}>
              <Typography.Text style={{ width: 96 }}>{WEEKDAYS[d.weekday - 1]}</Typography.Text>
              <Switch
                checked={d.isWorking}
                checkedChildren="Ishlaydi"
                unCheckedChildren="Dam"
                onChange={(on) =>
                  change(d.weekday, {
                    isWorking: on,
                    startTime: on ? (d.startTime ?? DEFAULT_START) : null,
                    endTime: on ? (d.endTime ?? DEFAULT_END) : null,
                  })
                }
              />
              {d.isWorking && (
                <TimePicker.RangePicker
                  format="HH:mm"
                  minuteStep={5}
                  allowClear={false}
                  needConfirm={false}
                  value={[
                    dayjs(d.startTime ?? DEFAULT_START, 'HH:mm'),
                    dayjs(d.endTime ?? DEFAULT_END, 'HH:mm'),
                  ]}
                  onChange={(range) => {
                    const [s, e] = (range ?? []) as [Dayjs | null, Dayjs | null];
                    if (s && e)
                      change(d.weekday, {
                        startTime: s.format('HH:mm'),
                        endTime: e.format('HH:mm'),
                      });
                  }}
                  style={{ flex: 1 }}
                />
              )}
            </Flex>
          ))}
        </Flex>
      )}
    </Drawer>
  );
}
