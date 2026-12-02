import { useState } from 'react';
import { Alert, App, Button, Card, Form, Input, Modal, Popconfirm, Space, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined } from '@ant-design/icons';
import axios from 'axios';
import { getErrorMessage } from '@/api/client';
import { useChairs, useCreateChair, useUpdateChair, type Chair } from '@/api/schedule';
import { EmptyState, ErrorState, PageHeader } from '@/components';

/** /settings/chairs (T-24, 2-qism): kreslolar — qo'shish, nomini o'zgartirish, nofaol qilish */
export default function ChairsPage() {
  const { message } = App.useApp();
  const chairs = useChairs();
  const create = useCreateChair();
  const update = useUpdateChair();
  const [form] = Form.useForm<{ name: string }>();
  const [modal, setModal] = useState<{ open: boolean; chair: Chair | null }>({
    open: false,
    chair: null,
  });
  const [error, setError] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  const onFinish = async ({ name }: { name: string }) => {
    setError(null);
    try {
      if (modal.chair) await update.mutateAsync({ id: modal.chair.id, dto: { name: name.trim() } });
      else await create.mutateAsync({ name: name.trim() });
      message.success(modal.chair ? 'Kreslo yangilandi' : "Kreslo qo'shildi");
      setModal({ open: false, chair: null });
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data?.code === 'CONFLICT') {
        form.setFields([{ name: 'name', errors: [getErrorMessage(e)] }]);
        return;
      }
      setError(getErrorMessage(e));
    }
  };

  const toggle = async (c: Chair) => {
    try {
      await update.mutateAsync({ id: c.id, dto: { isActive: !c.isActive } });
      message.success(c.isActive ? 'Kreslo nofaol qilindi' : 'Kreslo faollashtirildi');
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const columns: ColumnsType<Chair> = [
    { title: 'Nomi', dataIndex: 'name' },
    {
      title: 'Holat',
      dataIndex: 'isActive',
      width: 140,
      render: (active: boolean) => (active ? <Tag color="success">Faol</Tag> : <Tag>Nofaol</Tag>),
    },
    {
      title: 'Amallar',
      key: 'actions',
      align: 'right',
      width: 260,
      render: (_, c) => (
        <Space size={0}>
          <Button type="link" onClick={() => setModal({ open: true, chair: c })}>
            Nomini o'zgartirish
          </Button>
          <Popconfirm
            title={c.isActive ? 'Kreslo nofaol qilinsinmi?' : 'Kreslo faollashtirilsinmi?'}
            description={
              c.isActive ? "Yangi qabullarda tanlab bo'lmaydi, eski qabullar saqlanadi" : undefined
            }
            okText="Ha"
            cancelText="Yo'q"
            onConfirm={() => toggle(c)}
          >
            <Button type="link" danger={c.isActive}>
              {c.isActive ? 'Nofaol qilish' : 'Faollashtirish'}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Kreslolar"
        description="Qabul taqvimida tanlanadigan stomatologik kreslolar"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModal({ open: true, chair: null })}
          >
            Yangi kreslo
          </Button>
        }
      />
      <Card>
        {chairs.isError ? (
          <ErrorState message={getErrorMessage(chairs.error)} onRetry={() => chairs.refetch()} />
        ) : (
          <Table<Chair>
            rowKey="id"
            columns={columns}
            dataSource={chairs.data}
            loading={chairs.isPending || chairs.isFetching}
            pagination={false}
            locale={{
              emptyText: chairs.isPending ? ' ' : <EmptyState title="Kreslolar qo'shilmagan" />,
            }}
          />
        )}
      </Card>

      <Modal
        open={modal.open}
        title={modal.chair ? "Kreslo nomini o'zgartirish" : 'Yangi kreslo'}
        okText="Saqlash"
        cancelText="Bekor qilish"
        onOk={() => form.submit()}
        onCancel={() => setModal({ open: false, chair: null })}
        confirmLoading={saving}
        destroyOnHidden
        afterOpenChange={(visible) => {
          if (!visible) return;
          setError(null);
          form.setFieldsValue({ name: modal.chair?.name ?? '' });
        }}
      >
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
        <Form form={form} layout="vertical" onFinish={onFinish} disabled={saving}>
          <Form.Item
            name="name"
            label="Nomi"
            rules={[{ required: true, whitespace: true, message: 'Kreslo nomini kiriting' }]}
          >
            <Input placeholder="Kreslo 3" maxLength={50} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
