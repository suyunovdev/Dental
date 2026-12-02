import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Drawer,
  Flex,
  Input,
  Modal,
  Space,
  Tag,
  Typography,
} from 'antd';
import { Link } from 'react-router';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import {
  useChangeAppointmentStatus,
  type Appointment,
  type AppointmentStatus,
} from '@/api/appointments';
import { formatPhone } from '@/lib/format';
import { APPOINTMENT_STATUS_MAP } from '@/lib/labels';

interface Props {
  appointment: Appointment | null;
  canManage: boolean;
  onClose: () => void;
}

const fmt = (iso: string) => dayjs(iso).tz('Asia/Tashkent');

/** T-31: qabul tafsiloti va status tugmalari (backend qoidalari: status-transitions.ts) */
export default function AppointmentDrawer({ appointment: a, canManage, onClose }: Props) {
  const { message } = App.useApp();
  const change = useChangeAppointmentStatus();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const setStatus = async (status: AppointmentStatus, why?: string) => {
    if (!a) return;
    setError(null);
    try {
      await change.mutateAsync({ id: a.id, status, reason: why });
      message.success(`Holat: ${APPOINTMENT_STATUS_MAP[status].label}`);
      setCancelOpen(false);
      setReason('');
      onClose();
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const isToday = a ? fmt(a.startAt).isSame(dayjs().tz('Asia/Tashkent'), 'day') : false;
  const started = a ? dayjs(a.startAt).isBefore(dayjs()) : false;
  const s = a?.status;

  return (
    <Drawer open={a !== null} onClose={onClose} title="Qabul" size={420} destroyOnHidden>
      {a && (
        <Flex vertical gap={16}>
          {error && <Alert type="error" showIcon title={error} />}
          <Space>
            <Tag color={APPOINTMENT_STATUS_MAP[a.status].color}>
              {APPOINTMENT_STATUS_MAP[a.status].label}
            </Tag>
            {a.cancelReason && (
              <Typography.Text type="secondary">Sabab: {a.cancelReason}</Typography.Text>
            )}
          </Space>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="Bemor">
              <Link to={`/patients/${a.patient.id}`}>{a.patient.fullName}</Link>
              <div>
                <Typography.Text type="secondary">{formatPhone(a.patient.phone)}</Typography.Text>
              </div>
            </Descriptions.Item>
            <Descriptions.Item label="Shifokor">{a.doctor.fullName}</Descriptions.Item>
            <Descriptions.Item label="Kreslo">{a.chair?.name ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Vaqt">
              {fmt(a.startAt).format('DD.MM.YYYY, HH:mm')}–{fmt(a.endAt).format('HH:mm')}
            </Descriptions.Item>
            {a.arrivedAt && (
              <Descriptions.Item label="Keldi">
                {fmt(a.arrivedAt).format('HH:mm')}
              </Descriptions.Item>
            )}
            <Descriptions.Item label="Izoh">{a.note || '—'}</Descriptions.Item>
          </Descriptions>

          {canManage && (
            <Flex gap={8} wrap>
              {(s === 'SCHEDULED' || s === 'NO_SHOW') && isToday && (
                <Button
                  type="primary"
                  loading={change.isPending}
                  onClick={() => setStatus('ARRIVED')}
                >
                  Keldi
                </Button>
              )}
              {s === 'ARRIVED' && (
                <Button loading={change.isPending} onClick={() => setStatus('SCHEDULED')}>
                  "Keldi" ni bekor qilish
                </Button>
              )}
              {s === 'SCHEDULED' && started && (
                <Button loading={change.isPending} onClick={() => setStatus('NO_SHOW')}>
                  Kelmadi
                </Button>
              )}
              {(s === 'SCHEDULED' || s === 'ARRIVED') && (
                <Button danger onClick={() => setCancelOpen(true)}>
                  Bekor qilish
                </Button>
              )}
            </Flex>
          )}
          {canManage && (s === 'SCHEDULED' || s === 'ARRIVED') && (
            <Typography.Text type="secondary">
              Ko'chirish: taqvimda qabulni sudrab boshqa vaqtga yoki shifokorga qo'ying
            </Typography.Text>
          )}
          <Link to={`/patients/${a.patient.id}`}>
            <Button block>Bemor kartasi</Button>
          </Link>
        </Flex>
      )}

      <Modal
        open={cancelOpen}
        title="Qabulni bekor qilish"
        okText="Bekor qilish"
        okButtonProps={{ danger: true, disabled: !reason.trim(), loading: change.isPending }}
        cancelText="Yopish"
        onOk={() => setStatus('CANCELLED', reason.trim())}
        onCancel={() => setCancelOpen(false)}
        destroyOnHidden
      >
        <Typography.Paragraph>
          Qabulni bekor qilish sababini kiriting (majburiy):
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          autoFocus
        />
      </Modal>
    </Drawer>
  );
}
