import { Table, Tag, Typography } from 'antd';
import dayjs from '@/lib/dayjs';
import { usePatientAppointments, type Appointment } from '@/api/appointments';
import { APPOINTMENT_STATUS_MAP } from '@/lib/labels';
import { TabState } from './TabState';

export function AppointmentsTab({ patientId }: { patientId: number }) {
  const q = usePatientAppointments(patientId);
  return (
    <TabState query={q}>
      {() => (
        <Table<Appointment>
          rowKey="id"
          size="small"
          dataSource={[...(q.data ?? [])].sort((a, b) => b.startAt.localeCompare(a.startAt))}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: "Qabullar yo'q" }}
          scroll={{ x: 'max-content' }}
          columns={[
            {
              title: 'Sana va vaqt',
              dataIndex: 'startAt',
              render: (v: string, a) => (
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {dayjs(v).format('DD.MM.YYYY HH:mm')}–{dayjs(a.endAt).format('HH:mm')}
                </span>
              ),
            },
            { title: 'Shifokor', dataIndex: ['doctor', 'fullName'] },
            { title: 'Kreslo', dataIndex: ['chair', 'name'], render: (v?: string) => v ?? '—' },
            {
              title: 'Holat',
              dataIndex: 'status',
              render: (s: Appointment['status'], a) => (
                <>
                  <Tag color={APPOINTMENT_STATUS_MAP[s].color}>
                    {APPOINTMENT_STATUS_MAP[s].label}
                  </Tag>
                  {a.cancelReason && (
                    <Typography.Text type="secondary">{a.cancelReason}</Typography.Text>
                  )}
                </>
              ),
            },
            { title: 'Izoh', dataIndex: 'note', render: (v: string | null) => v ?? '—' },
          ]}
        />
      )}
    </TabState>
  );
}
