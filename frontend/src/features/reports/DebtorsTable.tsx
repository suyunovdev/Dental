import { useState } from 'react';
import { App, Button, Flex, Table, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { Link } from 'react-router';
import dayjs from '@/lib/dayjs';
import { downloadFile, getErrorMessage } from '@/api/client';
import { useDebtors, type DebtorRow } from '@/api/reports';
import { ErrorState, MoneyText } from '@/components';
import { formatPhone } from '@/lib/format';

/** Qarzdorlar (T-51): qarz bo'yicha tartib, telefon (tel:), oxirgi tashrif, Excel. Kassa va Hisobotlarda */
export function DebtorsTable() {
  const { message } = App.useApp();
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const pageSize = 20;
  const q = useDebtors({ page, pageSize });

  if (q.isError)
    return <ErrorState message={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  const pageSum = (q.data?.items ?? []).reduce((s, r) => s + r.debt, 0);

  return (
    <Flex vertical gap={12}>
      <Flex justify="space-between" align="center" wrap gap={8}>
        <Typography.Text type="secondary">
          Qarzdorlar: {q.data?.total ?? 0} ta bemor · sahifadagi qarz:{' '}
          <MoneyText amount={pageSum} bold />
        </Typography.Text>
        <Button
          icon={<DownloadOutlined />}
          loading={downloading}
          onClick={async () => {
            setDownloading(true);
            try {
              await downloadFile('/reports/debtors', { format: 'xlsx' });
            } catch (e) {
              message.error(getErrorMessage(e));
            } finally {
              setDownloading(false);
            }
          }}
        >
          Excel
        </Button>
      </Flex>
      <Table<DebtorRow>
        rowKey={(r) => r.patient.id}
        size="small"
        loading={q.isFetching}
        dataSource={q.data?.items ?? []}
        locale={{ emptyText: "Qarzdor bemor yo'q" }}
        scroll={{ x: 'max-content' }}
        pagination={{
          current: page,
          pageSize,
          total: q.data?.total ?? 0,
          onChange: setPage,
          hideOnSinglePage: true,
        }}
        columns={[
          {
            title: 'Bemor',
            dataIndex: ['patient', 'fullName'],
            render: (n: string, r) => <Link to={`/patients/${r.patient.id}?tab=balance`}>{n}</Link>,
          },
          {
            title: 'Telefon',
            dataIndex: ['patient', 'phone'],
            render: (p: string) => <a href={`tel:${p}`}>{formatPhone(p)}</a>,
          },
          {
            title: 'Qarz',
            dataIndex: 'debt',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} bold />,
          },
          { title: "To'lanmagan tashriflar", dataIndex: 'unpaidVisits', align: 'right' },
          {
            title: 'Eng eski qarz',
            dataIndex: 'oldestUnpaidAt',
            render: (v: string) => dayjs(v).format('DD.MM.YYYY'),
          },
          {
            title: 'Oxirgi tashrif',
            dataIndex: 'lastVisitAt',
            render: (v: string) => dayjs(v).format('DD.MM.YYYY'),
          },
        ]}
      />
    </Flex>
  );
}
