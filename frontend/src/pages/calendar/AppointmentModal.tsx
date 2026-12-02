import { useState } from 'react';
import { Alert, App, DatePicker, Form, Input, InputNumber, Modal, Select, TimePicker } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from '@/lib/dayjs';
import { appointmentErrorMessage, useCreateAppointment } from '@/api/appointments';
import { useChairs } from '@/api/schedule';
import { useDoctors } from '@/api/users';
import { useAuth } from '@/auth/useAuth';
import { PatientSelect } from '@/components';
import { PatientFormModal } from '@/pages/patients/PatientFormModal';
import type { Role } from '@/api/auth';

export interface AppointmentDraft {
  doctorId?: number;
  start?: Date;
  end?: Date;
  patientId?: number;
}

interface Props {
  draft: AppointmentDraft | null;
  onClose: () => void;
}

interface FormValues {
  patientId: number;
  doctorId: number;
  chairId?: number;
  date: Dayjs;
  time: Dayjs;
  durationMin: number;
  note?: string;
}

/** T-32: qabulga yozish oynasi (docs/dizayn/ekranlar.md, 7-bo'lim) */
export default function AppointmentModal({ draft, onClose }: Props) {
  const { message } = App.useApp();
  const { user } = useAuth();
  const [form] = Form.useForm<FormValues>();
  const doctors = useDoctors();
  const chairs = useChairs();
  const create = useCreateAppointment();
  const [error, setError] = useState<string | null>(null);
  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const role: Role = user?.roles.includes('ADMIN') ? 'ADMIN' : 'RECEPTIONIST';

  const onFinish = async (v: FormValues) => {
    setError(null);
    const start = dayjs.tz(
      `${v.date.format('YYYY-MM-DD')} ${v.time.format('HH:mm')}`,
      'YYYY-MM-DD HH:mm',
      'Asia/Tashkent',
    );
    try {
      await create.mutateAsync({
        patientId: v.patientId,
        doctorId: v.doctorId,
        chairId: v.chairId,
        startAt: start.toISOString(),
        endAt: start.add(v.durationMin, 'minute').toISOString(),
        note: v.note?.trim() || undefined,
      });
      message.success('Qabulga yozildi');
      onClose();
    } catch (e) {
      // 409 APPOINTMENT_DOCTOR/CHAIR_CONFLICT va 422 OUTSIDE_WORKING_HOURS — modal ichida qizil Alert
      setError(appointmentErrorMessage(e));
    }
  };

  return (
    <>
      <Modal
        open={draft !== null}
        title="Qabulga yozish"
        okText="Yozish"
        cancelText="Bekor qilish"
        onOk={() => form.submit()}
        onCancel={onClose}
        confirmLoading={create.isPending}
        centered
        style={{ maxWidth: 'calc(100vw - 32px)' }}
        styles={{ body: { maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' } }}
        destroyOnHidden
        afterOpenChange={(visible) => {
          if (!visible || !draft) return;
          setError(null);
          const start = draft.start ? dayjs(draft.start) : dayjs().add(1, 'hour').startOf('hour');
          const duration =
            draft.start && draft.end ? Math.max(10, dayjs(draft.end).diff(start, 'minute')) : 30;
          form.setFieldsValue({
            patientId: draft.patientId,
            doctorId: draft.doctorId,
            date: start,
            time: start,
            durationMin: Math.round(duration / 5) * 5,
          });
        }}
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
        <Form<FormValues>
          form={form}
          layout="vertical"
          onFinish={onFinish}
          disabled={create.isPending}
        >
          <Form.Item
            name="patientId"
            label="Bemor"
            rules={[{ required: true, message: 'Bemorni tanlang' }]}
          >
            <PatientSelect onCreateNew={() => setNewPatientOpen(true)} />
          </Form.Item>
          <Form.Item
            name="doctorId"
            label="Shifokor"
            rules={[{ required: true, message: 'Shifokorni tanlang' }]}
          >
            <Select
              loading={doctors.isPending}
              placeholder="Shifokor"
              options={doctors.data?.map((d) => ({
                value: d.id,
                label: d.specialty ? `${d.fullName} · ${d.specialty}` : d.fullName,
              }))}
            />
          </Form.Item>
          <Form.Item name="chairId" label="Kreslo">
            <Select
              allowClear
              loading={chairs.isPending}
              placeholder="Ixtiyoriy"
              options={chairs.data
                ?.filter((c) => c.isActive)
                .map((c) => ({ value: c.id, label: c.name }))}
            />
          </Form.Item>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Form.Item
              name="date"
              label="Sana"
              rules={[{ required: true, message: 'Sanani tanlang' }]}
            >
              <DatePicker
                format="DD.MM.YYYY"
                allowClear={false}
                disabledDate={(d) => d.isBefore(dayjs(), 'day')}
              />
            </Form.Item>
            <Form.Item
              name="time"
              label="Boshlanish"
              rules={[{ required: true, message: 'Vaqtni tanlang' }]}
            >
              <TimePicker format="HH:mm" minuteStep={5} needConfirm={false} allowClear={false} />
            </Form.Item>
            <Form.Item
              name="durationMin"
              label="Davomiylik"
              rules={[
                { required: true, message: 'Davomiylik' },
                { type: 'number', min: 10, max: 240, message: '10–240 daqiqa' },
                {
                  validator: (_, v: number) =>
                    v % 5 === 0 ? Promise.resolve() : Promise.reject(new Error('5 ga karrali')),
                },
              ]}
            >
              <InputNumber min={10} max={240} step={5} suffix="daq" style={{ width: 120 }} />
            </Form.Item>
          </div>
          <Form.Item name="note" label="Izoh">
            <Input.TextArea
              rows={2}
              maxLength={500}
              placeholder="Masalan: tish og'rig'i, birinchi tashrif"
            />
          </Form.Item>
        </Form>
      </Modal>

      <PatientFormModal
        open={newPatientOpen}
        onClose={() => setNewPatientOpen(false)}
        currentUserRole={role}
        onSuccess={(patient) => {
          setNewPatientOpen(false);
          form.setFieldValue('patientId', patient.id);
        }}
      />
    </>
  );
}
