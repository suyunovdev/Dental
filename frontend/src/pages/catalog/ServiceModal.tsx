import { useState } from 'react';
import { Alert, Form, Input, InputNumber, Modal, Select } from 'antd';
import axios from 'axios';
import {
  useCreateService,
  useUpdateService,
  type ServiceCategory,
  type ServiceDto,
  type ServiceItem,
} from '@/api/catalog';
import { getErrorMessage } from '@/api/client';
import { MoneyInput } from '@/components';

interface Props {
  open: boolean;
  service: ServiceItem | null;
  categories: ServiceCategory[];
  defaultCategoryId?: number;
  onClose: () => void;
}

interface FormValues {
  categoryId: number;
  name: string;
  code?: string;
  price: number;
  durationMin: number;
}

export default function ServiceModal({
  open,
  service,
  categories,
  defaultCategoryId,
  onClose,
}: Props) {
  const [form] = Form.useForm<FormValues>();
  const create = useCreateService();
  const update = useUpdateService();
  const [error, setError] = useState<string | null>(null);
  const price = Form.useWatch('price', form);
  const priceChanged = service !== null && price !== undefined && price !== service.price;
  const saving = create.isPending || update.isPending;

  const onFinish = async (values: FormValues) => {
    setError(null);
    const dto: ServiceDto = {
      categoryId: values.categoryId,
      name: values.name.trim(),
      code: values.code?.trim() || null,
      price: values.price,
      durationMin: values.durationMin,
    };
    try {
      if (service) await update.mutateAsync({ id: service.id, dto });
      else await create.mutateAsync(dto);
      onClose();
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data?.code === 'CONFLICT') {
        const msg = getErrorMessage(e);
        form.setFields([{ name: msg.includes('kod') ? 'code' : 'name', errors: [msg] }]);
        return;
      }
      setError(getErrorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      title={service ? 'Xizmatni tahrirlash' : 'Yangi xizmat'}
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
        form.setFieldsValue(
          service
            ? { ...service, code: service.code ?? undefined }
            : { categoryId: defaultCategoryId, durationMin: 30 },
        );
      }}
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Form<FormValues> form={form} layout="vertical" onFinish={onFinish} disabled={saving}>
        <Form.Item
          name="categoryId"
          label="Toifa"
          rules={[{ required: true, message: 'Toifani tanlang' }]}
        >
          <Select
            options={categories.map((c) => ({ value: c.id, label: c.name, disabled: !c.isActive }))}
            placeholder="Toifa"
          />
        </Form.Item>
        <Form.Item
          name="name"
          label="Xizmat nomi"
          rules={[{ required: true, whitespace: true, message: 'Xizmat nomini kiriting' }]}
        >
          <Input placeholder="Kariesni davolash (plomba)" />
        </Form.Item>
        <Form.Item name="code" label="Kod">
          <Input placeholder="T-02" style={{ width: 160 }} />
        </Form.Item>
        <Form.Item
          name="price"
          label="Narx"
          rules={[{ required: true, message: 'Narxni kiriting' }]}
        >
          <MoneyInput style={{ width: 220 }} />
        </Form.Item>
        {priceChanged && (
          <Alert
            type="info"
            showIcon
            title="Yangi narx faqat bundan keyingi tashriflarga ta'sir qiladi"
            style={{ marginTop: -8, marginBottom: 16 }}
          />
        )}
        <Form.Item
          name="durationMin"
          label="Taxminiy vaqt"
          rules={[{ required: true, message: 'Davomiylikni kiriting' }]}
        >
          <InputNumber
            min={5}
            max={240}
            step={5}
            precision={0}
            suffix="daq"
            style={{ width: 160 }}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
