import { useState } from 'react';
import { Alert, Form, Input, InputNumber, Modal, Switch } from 'antd';
import axios from 'axios';
import {
  useCreateCategory,
  useUpdateCategory,
  type CategoryDto,
  type ServiceCategory,
} from '@/api/catalog';
import { getErrorMessage } from '@/api/client';

interface Props {
  open: boolean;
  category: ServiceCategory | null;
  onClose: () => void;
}

export default function CategoryModal({ open, category, onClose }: Props) {
  const [form] = Form.useForm<CategoryDto>();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const [error, setError] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  const onFinish = async (values: CategoryDto) => {
    setError(null);
    const dto = { ...values, name: values.name.trim() };
    try {
      if (category) await update.mutateAsync({ id: category.id, dto });
      else await create.mutateAsync(dto);
      onClose();
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data?.code === 'CONFLICT') {
        form.setFields([{ name: 'name', errors: [getErrorMessage(e)] }]);
        return;
      }
      setError(getErrorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      title={category ? 'Toifani tahrirlash' : 'Yangi toifa'}
      okText="Saqlash"
      cancelText="Bekor qilish"
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={saving}
      centered
      style={{ maxWidth: 'calc(100vw - 32px)' }}
      styles={{ body: { maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' } }}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (!visible) return;
        setError(null);
        form.setFieldsValue(category ?? { name: '', isActive: true });
      }}
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Form<CategoryDto> form={form} layout="vertical" onFinish={onFinish} disabled={saving}>
        <Form.Item
          name="name"
          label="Nomi"
          rules={[{ required: true, whitespace: true, message: 'Toifa nomini kiriting' }]}
        >
          <Input placeholder="Terapiya" />
        </Form.Item>
        <Form.Item name="sortOrder" label="Tartib raqami" tooltip="Ro'yxatda kichigi tepada turadi">
          <InputNumber min={0} precision={0} style={{ width: 160 }} />
        </Form.Item>
        {category && (
          <Form.Item name="isActive" label="Faol" valuePropName="checked">
            <Switch />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}
