import { Table, Typography } from 'antd';
import dayjs, { CLINIC_TZ } from '@/lib/dayjs';
import { usePatientAppointments, type Appointment } from '@/api/appointments';
import { StatusTag } from '@/components';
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
                  {dayjs(v).tz(CLINIC_TZ).format('DD.MM.YYYY HH:mm')}–{dayjs(a.endAt).tz(CLINIC_TZ).format('HH:mm')}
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
                  <StatusTag type="appointment" value={s} />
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
