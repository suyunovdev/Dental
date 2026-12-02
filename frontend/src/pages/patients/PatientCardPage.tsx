import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Flex,
  Result,
  Skeleton,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { CalendarOutlined, EditOutlined } from '@ant-design/icons';
import axios from 'axios';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import dayjs from '@/lib/dayjs';
import type { Role } from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { usePatient } from '@/api/patients';
import { useAuth } from '@/auth/useAuth';
import { ErrorState } from '@/components';
import { formatPhone, getAge } from '@/lib/format';
import { GENDER_MAP } from '@/lib/labels';
import { useTablet } from '@/lib/useTablet';
import AppointmentModal, { type AppointmentDraft } from '@/pages/calendar/AppointmentModal';
import { PatientFormModal } from './PatientFormModal';
import { AppointmentsTab } from './card/AppointmentsTab';
import { AuditTab } from './card/AuditTab';
import { FilesTab } from './card/FilesTab';
import { PlansTab } from './card/PlansTab';
import { TeethTab } from './card/TeethTab';
import { VisitsTab } from './card/VisitsTab';
import { PatientBalance } from '@/features/payments/PatientBalance';

/** Tahrirlash huquqi uchun eng keng rol (PatientsRoute bilan bir xil tartib) */
const ROLE_PRIORITY: Role[] = ['ADMIN', 'RECEPTIONIST', 'DOCTOR', 'CASHIER'];

/** /patients/:id (T-42): bemorning butun tarixi bitta sahifada, tablar rolga qarab */
export default function PatientCardPage() {
  const id = Number(useParams().id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const patient = usePatient(id);
  const isTablet = useTablet();
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState<AppointmentDraft | null>(null);

  const roles = user?.roles ?? [];
  const has = (...r: Role[]) => r.some((x) => roles.includes(x));
  const editRole = ROLE_PRIORITY.find((r) => roles.includes(r)) ?? 'CASHIER';
  const canEdit = has('ADMIN', 'RECEPTIONIST', 'DOCTOR');
  const canBook = has('ADMIN', 'RECEPTIONIST');
  const medical = has('ADMIN', 'DOCTOR');

  if (patient.isPending) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (patient.isError || !patient.data) {
    if (axios.isAxiosError(patient.error) && patient.error.response?.status === 404) {
      return (
        <Result
          status="404"
          title="Bemor topilmadi"
          extra={<Button onClick={() => navigate('/patients')}>Bemorlar ro'yxatiga</Button>}
        />
      );
    }
    return (
      <ErrorState message={getErrorMessage(patient.error)} onRetry={() => patient.refetch()} />
    );
  }
  const p = patient.data;
  const age = getAge(p.birthDate);

  const general = (
    <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
      <Descriptions.Item label="F.I.Sh.">{p.fullName}</Descriptions.Item>
      <Descriptions.Item label="Tug'ilgan sana">
        {p.birthDate ? `${dayjs(p.birthDate).format('DD.MM.YYYY')} (${age} yosh)` : '—'}
      </Descriptions.Item>
      <Descriptions.Item label="Jinsi">{p.gender ? GENDER_MAP[p.gender] : '—'}</Descriptions.Item>
      <Descriptions.Item label="Telefon">
        <a href={`tel:${p.phone}`}>{formatPhone(p.phone)}</a>
        {p.phone2 && (
          <>
            {' · '}
            <a href={`tel:${p.phone2}`}>{formatPhone(p.phone2)}</a>
          </>
        )}
      </Descriptions.Item>
      <Descriptions.Item label="Manzil">{p.address ?? '—'}</Descriptions.Item>
      <Descriptions.Item label="Telegram">
        {p.telegramLinked ? 'Ulangan' : 'Ulanmagan'}
      </Descriptions.Item>
      <Descriptions.Item label="Allergiya / muhim kasallik" span={2}>
        {p.allergies ? (
          <Typography.Text type="danger" strong>
            {p.allergies}
          </Typography.Text>
        ) : (
          "Yo'q"
        )}
      </Descriptions.Item>
      <Descriptions.Item label="Izoh" span={2}>
        {p.note ?? '—'}
      </Descriptions.Item>
      <Descriptions.Item label="Ro'yxatga olingan">
        {dayjs(p.createdAt).format('DD.MM.YYYY')}
      </Descriptions.Item>
    </Descriptions>
  );

  const tabs = [
    { key: 'general', label: 'Umumiy', children: general },
    ...(has('ADMIN', 'RECEPTIONIST', 'DOCTOR')
      ? [{ key: 'appointments', label: 'Qabullar', children: <AppointmentsTab patientId={id} /> }]
      : []),
    ...(medical
      ? [
          { key: 'teeth', label: 'Tish formulasi', children: <TeethTab patientId={id} /> },
          { key: 'visits', label: 'Tashriflar', children: <VisitsTab patientId={id} /> },
          {
            key: 'plans',
            label: 'Davolash rejasi',
            children: <PlansTab patientId={id} canEdit={has('DOCTOR')} />,
          },
          {
            key: 'files',
            label: 'Fayllar',
            children: <FilesTab patientId={id} canDelete={has('ADMIN')} />,
          },
        ]
      : []),
  ];
  if (has('ADMIN', 'CASHIER', 'RECEPTIONIST')) {
    tabs.push({ key: 'balance', label: 'Balans', children: <PatientBalance patientId={id} /> });
  }
  if (has('ADMIN')) {
    tabs.push({ key: 'audit', label: "O'zgarishlar", children: <AuditTab patientId={id} /> });
  }
  const active = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab')! : 'general';

  return (
    <Flex vertical gap={16}>
      <Card size="small">
        <Flex justify="space-between" align="start" wrap gap={12}>
          <div>
            <Flex gap={8} align="center" wrap>
              <Typography.Title level={3} style={{ margin: 0 }}>
                {p.fullName}
              </Typography.Title>
              {p.isArchived && <Tag>Arxivda</Tag>}
              <Tag color={p.telegramLinked ? 'blue' : 'default'}>
                Telegram: {p.telegramLinked ? 'ulangan' : 'ulanmagan'}
              </Tag>
            </Flex>
            <Typography.Text type="secondary">
              {age !== null && `${age} yosh · `}
              <a href={`tel:${p.phone}`}>{formatPhone(p.phone)}</a>
              {p.phone2 && (
                <>
                  {' · '}
                  <a href={`tel:${p.phone2}`}>{formatPhone(p.phone2)}</a>
                </>
              )}
            </Typography.Text>
          </div>
          <Flex gap={8} wrap>
            {canEdit && (
              <Button
                size={isTablet ? 'large' : 'middle'}
                icon={<EditOutlined />}
                onClick={() => setEditOpen(true)}
              >
                {editRole === 'DOCTOR' ? 'Allergiyani tahrirlash' : 'Tahrirlash'}
              </Button>
            )}
            {canBook && !p.isArchived && (
              <Button
                size={isTablet ? 'large' : 'middle'}
                type="primary"
                icon={<CalendarOutlined />}
                onClick={() => {
                  const start = dayjs().add(1, 'hour').startOf('hour');
                  setDraft({
                    patientId: p.id,
                    start: start.toDate(),
                    end: start.add(30, 'minute').toDate(),
                  });
                }}
              >
                Qabulga yozish
              </Button>
            )}
          </Flex>
        </Flex>
        {p.allergies && (
          <Alert
            type="error"
            showIcon
            style={{ marginTop: 12 }}
            title={`Diqqat! Allergiya / muhim kasallik: ${p.allergies}`}
          />
        )}
      </Card>

      <Card size="small">
        <Tabs
          activeKey={active}
          onChange={(k) => setParams(k === 'general' ? {} : { tab: k }, { replace: true })}
          items={tabs}
          destroyOnHidden
        />
      </Card>

      <PatientFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSuccess={() => setEditOpen(false)}
        initialData={p}
        currentUserRole={editRole}
      />
      <AppointmentModal draft={draft} onClose={() => setDraft(null)} />
    </Flex>
  );
}
