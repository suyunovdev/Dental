import { Collapse, Descriptions, Empty, Flex, Table, Tag, Typography } from 'antd';
import { Link } from 'react-router';
import dayjs from '@/lib/dayjs';
import { usePatientVisits, type Visit, type VisitServiceLine } from '@/api/visits';
import { MoneyText } from '@/components';
import { TabState } from './TabState';

/** Tashriflar: yangisi birinchi, ochilganda tashxis va xizmatlar */
export function VisitsTab({ patientId }: { patientId: number }) {
  const q = usePatientVisits(patientId);
  return (
    <TabState query={q}>
      {() =>
        q.data?.length ? (
          <Collapse
            items={q.data.map((v: Visit) => ({
              key: v.id,
              label: (
                <Flex gap={8} wrap align="center">
                  <Typography.Text strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {dayjs(v.startedAt).format('DD.MM.YYYY HH:mm')}
                  </Typography.Text>
                  <Typography.Text>{v.doctor.fullName}</Typography.Text>
                  <Tag color={v.status === 'OPEN' ? 'processing' : 'success'}>
                    {v.status === 'OPEN' ? 'Ochiq' : 'Yakunlangan'}
                  </Tag>
                  {v.diagnosis && <Typography.Text type="secondary">{v.diagnosis}</Typography.Text>}
                </Flex>
              ),
              extra: <MoneyText amount={v.total} bold />,
              children: (
                <>
                  <Descriptions size="small" column={1} style={{ marginBottom: 12 }}>
                    <Descriptions.Item label="Shikoyat">{v.complaint ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="Tashxis">{v.diagnosis ?? '—'}</Descriptions.Item>
                    {v.note && <Descriptions.Item label="Izoh">{v.note}</Descriptions.Item>}
                  </Descriptions>
                  <Table<VisitServiceLine>
                    rowKey="id"
                    size="small"
                    pagination={false}
                    dataSource={v.services}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: "Xizmat yo'q" }}
                    columns={[
                      { title: 'Xizmat', dataIndex: 'serviceName' },
                      {
                        title: 'Tish',
                        dataIndex: 'toothNumber',
                        render: (t: number | null) => t ?? '—',
                      },
                      { title: 'Miqdor', dataIndex: 'quantity', align: 'right' },
                      {
                        title: 'Summa',
                        dataIndex: 'amount',
                        align: 'right',
                        render: (n: number) => <MoneyText amount={n} />,
                      },
                    ]}
                  />
                  <Flex justify="end" style={{ marginTop: 8 }}>
                    <Link to={`/visits/${v.id}`}>Tashrifni ochish →</Link>
                  </Flex>
                </>
              ),
            }))}
          />
        ) : (
          <Empty description="Tashriflar yo'q" />
        )
      }
    </TabState>
  );
}
