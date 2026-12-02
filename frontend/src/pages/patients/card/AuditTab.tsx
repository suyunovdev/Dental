import { useState } from 'react';
import { Flex, Table, Tag, Typography } from 'antd';
import axios from 'axios';
import dayjs from '@/lib/dayjs';
import { usePatientAuditLogs, type AuditLogEntry } from '@/api/auditLogs';
import { EmptyState } from '@/components';
import { AUDIT_ACTION_META, extractAuditChanges } from './auditDiff';
import { TabState } from './TabState';

/** T-59: Bemor kartasidagi "O'zgarishlar" tabi (faqat ADMIN, GET /audit-logs?entity=Patient&entityId=...) */
export function AuditTab({ patientId }: { patientId: number }) {
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const q = usePatientAuditLogs(patientId, page, pageSize);

  // T-58 endpointi backend'ga hali qo'shilmagan bo'lsa, xato o'rniga tushunarli holat ko'rsatamiz
  if (q.isError && axios.isAxiosError(q.error) && q.error.response?.status === 404) {
    return (
      <EmptyState
        title="Amallar jurnali endpointi hali ulanmagan"
        description="Backend T-58 (GET /api/audit-logs) ishga tushgach, bemor kartasidagi barcha o'zgarishlar shu yerda ko'rinadi."
      />
    );
  }

  return (
    <TabState query={q}>
      {() => (
        <Table<AuditLogEntry>
          rowKey="id"
          size="small"
          loading={q.isFetching}
          dataSource={q.data?.items ?? []}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: "O'zgarishlar tarixi yo'q" }}
          pagination={{
            current: page,
            pageSize,
            total: q.data?.total ?? 0,
            onChange: setPage,
            hideOnSinglePage: true,
          }}
          columns={[
            {
              title: 'Sana va vaqt',
              dataIndex: 'createdAt',
              width: 150,
              render: (v: string) => (
                <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {dayjs(v).format('DD.MM.YYYY HH:mm')}
                </span>
              ),
            },
            {
              title: 'Kim',
              dataIndex: ['actor', 'fullName'],
              width: 180,
              render: (name?: string) => name ?? 'Tizim',
            },
            {
              title: 'Amal',
              dataIndex: 'action',
              width: 130,
              render: (action: string) => {
                const meta = AUDIT_ACTION_META[action] ?? { label: action, color: 'default' };
                return <Tag color={meta.color}>{meta.label}</Tag>;
              },
            },
            {
              title: "O'zgarish (oldin → keyin)",
              key: 'changes',
              render: (_: unknown, entry: AuditLogEntry) => {
                const changes = extractAuditChanges(entry.before, entry.after);
                if (changes.length === 0) {
                  return entry.summary ? (
                    <Typography.Text>{entry.summary}</Typography.Text>
                  ) : (
                    <Typography.Text type="secondary">—</Typography.Text>
                  );
                }
                return (
                  <Flex vertical gap={4}>
                    {entry.summary && (
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {entry.summary}
                      </Typography.Text>
                    )}
                    {changes.map((c) => (
                      <div key={c.field} style={{ fontSize: 13 }}>
                        <Typography.Text strong>{c.label}: </Typography.Text>
                        <Typography.Text type="secondary" delete={c.before !== '—'}>
                          {c.before}
                        </Typography.Text>
                        {' → '}
                        <Typography.Text>{c.after}</Typography.Text>
                      </div>
                    ))}
                  </Flex>
                );
              },
            },
          ]}
        />
      )}
    </TabState>
  );
}
