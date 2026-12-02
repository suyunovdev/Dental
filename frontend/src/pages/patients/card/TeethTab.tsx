import { useState } from 'react';
import { Card, List, Typography } from 'antd';
import dayjs from '@/lib/dayjs';
import { usePatientTeeth, useToothHistory } from '@/api/visits';
import ToothChart from '@/features/tooth-chart/ToothChart';
import { TOOTH_STATUS_MAP } from '@/lib/labels';
import { TabState } from './TabState';

/** Faqat o'qish: holat tashrif ichida yoziladi (T-41/T-43) */
export function TeethTab({ patientId }: { patientId: number }) {
  const teeth = usePatientTeeth(patientId);
  const [tooth, setTooth] = useState<number | null>(null);
  const history = useToothHistory(patientId, tooth);
  return (
    <TabState query={teeth}>
      {() => (
        <>
          <ToothChart teeth={teeth.data ?? []} selected={tooth} onSelect={setTooth} />
          {tooth && (
            <Card size="small" title={`Tish ${tooth} — tarix`} style={{ marginTop: 16 }}>
              <List
                size="small"
                loading={history.isPending}
                dataSource={history.data ?? []}
                locale={{ emptyText: "Bu tish bo'yicha yozuv yo'q (sog'lom)" }}
                renderItem={(r) => (
                  <List.Item>
                    <Typography.Text>
                      <b>{TOOTH_STATUS_MAP[r.status].label}</b> ·{' '}
                      {dayjs(r.createdAt).format('DD.MM.YYYY')} · {r.doctor.fullName}
                      {r.note && ` · ${r.note}`}
                    </Typography.Text>
                  </List.Item>
                )}
              />
            </Card>
          )}
        </>
      )}
    </TabState>
  );
}
