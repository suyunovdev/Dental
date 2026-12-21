import { useCallback, useMemo, useState } from 'react';
import { Calendar, dayjsLocalizer, Views, type View, type SlotInfo } from 'react-big-calendar';
import withDragAndDropModule, {
  type EventInteractionArgs,
} from 'react-big-calendar/lib/addons/dragAndDrop';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import 'react-big-calendar/lib/addons/dragAndDrop/styles.css';
import './calendar-dark.css';
import { Alert, App, Button, Card, Flex, Select, Spin, Switch, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from '@/lib/dayjs';
import { formatPhone } from '@/lib/format';
import { getErrorMessage } from '@/api/client';
import {
  appointmentErrorMessage,
  useAppointments,
  useMoveAppointment,
  useSchedules,
  type Appointment,
} from '@/api/appointments';
import { useChairs } from '@/api/schedule';
import { useDoctors } from '@/api/users';
import { useAuth } from '@/auth/useAuth';
import { ErrorState } from '@/components';
import { useTone } from '@/lib/useTone';
import AppointmentDrawer from './AppointmentDrawer';
import AppointmentModal, { type AppointmentDraft } from './AppointmentModal';

interface CalEvent {
  id: number;
  title: string;
  start: Date;
  end: Date;
  resourceId: number;
  appointment: Appointment;
}

interface Resource {
  id: number;
  fullName: string;
}

/**
 * Taqvim brauzer (klinika kompyuteri — Toshkent) vaqtida ishlaydi. Global dayjs'da `tz` plagini
 * va Toshkent sukut zonasi bor; react-big-calendar `dayjs.tz` ni ko'rsa vaqt o'qini UTC'ga siljitadi
 * (08:00 o'rniga 03:00). Shuning uchun lokalizatorga `tz` siz o'ram beriladi.
 */
const plainDayjs = new Proxy(dayjs, {
  get: (target, prop, receiver) =>
    prop === 'tz' ? undefined : Reflect.get(target, prop, receiver),
});
const localizer = dayjsLocalizer(plainDayjs);
// CommonJS addon: dev'da (Vite) `default` ichida keladi, build'da to'g'ridan-to'g'ri
const withDragAndDrop =
  (withDragAndDropModule as unknown as { default?: typeof withDragAndDropModule }).default ??
  withDragAndDropModule;
const DnDCalendar = withDragAndDrop<CalEvent, Resource>(Calendar);

// 1970-yilda Toshkent UTC+6 bo'lgan: bugungi sana bilan beriladi (soat farqi chalkashmasin)
const MIN = dayjs().hour(8).minute(0).second(0).millisecond(0).toDate();
const MAX = dayjs().hour(20).minute(0).second(0).millisecond(0).toDate();
const MOVABLE = new Set(['SCHEDULED', 'ARRIVED']);

const messages = {
  today: 'Bugun',
  previous: 'Oldingi',
  next: 'Keyingi',
  day: 'Kun',
  week: 'Hafta',
  date: 'Sana',
  time: 'Vaqt',
  event: 'Qabul',
  noEventsInRange: "Bu oraliqda qabul yo'q",
  showMore: (n: number) => `+${n} yana`,
};

const formats = {
  timeGutterFormat: 'HH:mm',
  // Vaqt kartochka ichida (EventBox) ko'rsatiladi: qisqa qabulda ham bemor ismi sig'sin
  eventTimeRangeFormat: () => '',
  dayHeaderFormat: 'dddd, D MMMM',
  dayRangeHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
    `${dayjs(start).format('D MMM')} – ${dayjs(end).format('D MMM YYYY')}`,
};

/** ISO weekday: 1 = dushanba ... 7 = yakshanba */
const isoWeekday = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Kartochka: avval bemor F.I.Sh., yonida vaqt (30 daqiqalik qabulda ham ism ko'rinadi) */
function EventBox({ event }: { event: CalEvent }) {
  return (
    <div style={{ lineHeight: 1.25, overflow: 'hidden' }}>
      <strong>{event.title}</strong>{' '}
      <span style={{ opacity: 0.75, fontSize: 11 }}>
        {dayjs(event.start).format('HH:mm')}–{dayjs(event.end).format('HH:mm')}
      </span>
    </div>
  );
}

/** /calendar (T-31): kun — shifokorlar ustun-ustun, hafta — bitta shifokor */
export default function CalendarPage() {
  const { message } = App.useApp();
  const { user } = useAuth();
  const tone = useTone();
  const isDoctorOnly =
    !!user &&
    user.roles.includes('DOCTOR') &&
    !user.roles.some((r) => r === 'ADMIN' || r === 'RECEPTIONIST');
  const canManage = !!user && user.roles.some((r) => r === 'ADMIN' || r === 'RECEPTIONIST');

  const [date, setDate] = useState(() => new Date());
  const [view, setView] = useState<View>(Views.DAY);
  const [doctorFilter, setDoctorFilter] = useState<number[]>([]);
  const [weekDoctor, setWeekDoctor] = useState<number | undefined>(
    isDoctorOnly ? user?.id : undefined,
  );
  const [chairId, setChairId] = useState<number | undefined>();
  const [showCancelled, setShowCancelled] = useState(false);
  const [draft, setDraft] = useState<AppointmentDraft | null>(null);
  const [selected, setSelected] = useState<Appointment | null>(null);

  const doctors = useDoctors();
  const chairs = useChairs();
  const move = useMoveAppointment();

  const range = useMemo(() => {
    const d = dayjs(date);
    const [from, to] =
      view === Views.WEEK
        ? [d.startOf('week'), d.endOf('week')]
        : [d.startOf('day'), d.endOf('day')];
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      chairId,
      doctorId: view === Views.WEEK ? weekDoctor : undefined,
    };
  }, [date, view, chairId, weekDoctor]);
  const weekNeedsDoctor = view === Views.WEEK && !weekDoctor;
  const appointments = useAppointments(weekNeedsDoctor ? null : range);

  const resources = useMemo<Resource[]>(() => {
    const all = doctors.data ?? [];
    if (isDoctorOnly) return all.filter((d) => d.id === user?.id);
    return doctorFilter.length ? all.filter((d) => doctorFilter.includes(d.id)) : all;
  }, [doctors.data, doctorFilter, isDoctorOnly, user?.id]);

  const visibleDoctorIds = useMemo(
    () => (view === Views.WEEK ? (weekDoctor ? [weekDoctor] : []) : resources.map((r) => r.id)),
    [view, weekDoctor, resources],
  );
  const schedules = useSchedules(visibleDoctorIds);

  const events = useMemo<CalEvent[]>(
    () =>
      (appointments.data ?? [])
        .filter((a) => showCancelled || a.status !== 'CANCELLED')
        .filter((a) => view === Views.WEEK || resources.some((r) => r.id === a.doctor.id))
        .map((a) => ({
          id: a.id,
          title: a.patient.fullName,
          start: new Date(a.startAt),
          end: new Date(a.endAt),
          resourceId: a.doctor.id,
          appointment: a,
        })),
    [appointments.data, showCancelled, view, resources],
  );

  const eventPropGetter = useCallback(
    (e: CalEvent) => {
      const a = e.appointment;
      const color = a.doctor.color ?? '#0369A1';
      const line = tone.line(color);
      const style: React.CSSProperties = {
        ...tone.doctorCard(color),
        borderLeft: `4px solid ${line}`,
        borderRadius: 6,
        fontSize: 12,
      };
      if (a.status === 'ARRIVED') style.boxShadow = `inset 0 0 0 2px ${line}`;
      if (a.status === 'IN_PROGRESS') Object.assign(style, { background: color, color: '#FFFFFF' });
      if (a.status === 'COMPLETED') style.opacity = 0.55;
      if (a.status === 'NO_SHOW')
        Object.assign(
          style,
          tone.dark
            ? { background: '#2B383D', borderLeftColor: '#64757A', color: '#B8C4C5' }
            : { background: '#E5E7EB', borderLeftColor: '#9CA3AF', color: '#4B5563' },
        );
      if (a.status === 'CANCELLED')
        Object.assign(style, {
          background: 'var(--ant-color-fill-alter)',
          color: 'var(--ant-color-text-tertiary)',
          textDecoration: 'line-through',
        });
      return { style };
    },
    [tone],
  );

  const slotPropGetter = useCallback(
    (d: Date, resourceId?: number | string) => {
      const doctorId = Number(resourceId ?? weekDoctor);
      const days = schedules.get(doctorId);
      if (!days) return {};
      const day = days.find((x) => x.weekday === isoWeekday(d));
      const minute = d.getHours() * 60 + d.getMinutes();
      const toMin = (t: string | null) =>
        t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : 0;
      const working =
        day?.isWorking && minute >= toMin(day.startTime) && minute < toMin(day.endTime);
      return working ? {} : { style: { backgroundColor: tone.dark ? '#0D1517' : '#F3F4F6' } };
    },
    [schedules, weekDoctor, tone],
  );

  const onMove = useCallback(
    async ({ event, start, end, resourceId }: EventInteractionArgs<CalEvent>) => {
      const doctorId = resourceId !== undefined ? Number(resourceId) : event.resourceId;
      try {
        await move.mutateAsync({
          id: event.id,
          dto: {
            startAt: new Date(start).toISOString(),
            endAt: new Date(end).toISOString(),
            ...(doctorId !== event.resourceId && { doctorId }),
          },
        });
        message.success("Qabul ko'chirildi");
      } catch (e) {
        message.error(appointmentErrorMessage(e));
      }
    },
    [move, message],
  );

  const onSelectSlot = useCallback(
    (slot: SlotInfo) => {
      if (!canManage) return;
      setDraft({
        start: slot.start,
        end: slot.end,
        doctorId: slot.resourceId !== undefined ? Number(slot.resourceId) : weekDoctor,
      });
    },
    [canManage, weekDoctor],
  );

  const doctorOptions = (doctors.data ?? []).map((d) => ({ value: d.id, label: d.fullName }));

  return (
    <>
      <Flex justify="space-between" align="center" wrap gap={12} style={{ marginBottom: 16 }}>
        <Flex gap={12} wrap align="center">
          {!isDoctorOnly && view === Views.DAY && (
            <Select
              mode="multiple"
              allowClear
              placeholder="Hamma shifokorlar"
              value={doctorFilter}
              onChange={setDoctorFilter}
              options={doctorOptions}
              style={{ minWidth: 260 }}
              maxTagCount="responsive"
            />
          )}
          {!isDoctorOnly && view === Views.WEEK && (
            <Select
              allowClear
              placeholder="Shifokorni tanlang"
              value={weekDoctor}
              onChange={setWeekDoctor}
              options={doctorOptions}
              style={{ minWidth: 240 }}
            />
          )}
          <Select
            allowClear
            placeholder="Kreslo"
            value={chairId}
            onChange={setChairId}
            options={(chairs.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            style={{ width: 160 }}
          />
          <Flex align="center" gap={6}>
            <Switch size="small" checked={showCancelled} onChange={setShowCancelled} />
            <Typography.Text type="secondary">Bekor qilinganlarni ko'rsatish</Typography.Text>
          </Flex>
        </Flex>
        {canManage && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setDraft({ doctorId: weekDoctor })}
          >
            Qabulga yozish
          </Button>
        )}
      </Flex>

      {weekNeedsDoctor && (
        <Alert
          type="info"
          showIcon
          title="Haftalik ko'rinish uchun shifokorni tanlang"
          style={{ marginBottom: 12 }}
        />
      )}

      <Card styles={{ body: { padding: 12 } }}>
        {appointments.isError ? (
          <ErrorState
            message={getErrorMessage(appointments.error)}
            onRetry={() => appointments.refetch()}
          />
        ) : (
          <Spin spinning={appointments.isPending && !weekNeedsDoctor}>
            <div style={{ height: 'calc(100vh - 260px)', minHeight: 560 }}>
              <DnDCalendar
                localizer={localizer}
                culture="uz-latn"
                messages={messages}
                formats={formats}
                events={events}
                date={date}
                onNavigate={setDate}
                view={view}
                onView={setView}
                views={[Views.DAY, Views.WEEK]}
                resources={view === Views.DAY ? resources : undefined}
                resourceIdAccessor="id"
                resourceTitleAccessor="fullName"
                step={15}
                timeslots={4}
                min={MIN}
                max={MAX}
                eventPropGetter={eventPropGetter}
                slotPropGetter={slotPropGetter}
                tooltipAccessor={(e) =>
                  `${e.appointment.patient.fullName} · ${formatPhone(e.appointment.patient.phone)}`
                }
                selectable={canManage}
                onSelectSlot={onSelectSlot}
                onSelectEvent={(e) => setSelected(e.appointment)}
                draggableAccessor={(e) => canManage && MOVABLE.has(e.appointment.status)}
                resizableAccessor={(e) => canManage && MOVABLE.has(e.appointment.status)}
                onEventDrop={onMove}
                onEventResize={onMove}
                components={{ event: EventBox }}
                dayLayoutAlgorithm="no-overlap"
                popup
              />
            </div>
          </Spin>
        )}
      </Card>

      <AppointmentModal draft={draft} onClose={() => setDraft(null)} />
      <AppointmentDrawer
        appointment={selected}
        canManage={canManage}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
