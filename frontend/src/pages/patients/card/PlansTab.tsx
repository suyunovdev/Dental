import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Dropdown,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Table,
  Tag,
  Typography,
} from 'antd';
import { MoreOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from '@/lib/dayjs';
import { getErrorMessage } from '@/api/client';
import { useServices } from '@/api/catalog';
import {
  useAddPlanItem,
  useCreatePlan,
  usePatientPlans,
  useUpdatePlan,
  useUpdatePlanItem,
  type PlanItem,
  type TreatmentPlan,
} from '@/api/plans';
import { usePatientVisits } from '@/api/visits';
import { MoneyText } from '@/components';
import { ALL_TEETH } from '@/features/tooth-chart/fdi';
import { PLAN_ITEM_STATUS_MAP, PLAN_STATUS_MAP } from '@/lib/labels';
import { TabState } from './TabState';

interface ItemForm {
  serviceId: number;
  toothNumber?: number;
  stage: number;
  quantity: number;
  note?: string;
}

const sum = (items: PlanItem[]) =>
  items.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + i.amount, 0);

/** Davolash rejasi (T-42): bosqichlar bo'yicha guruh, bosqich jami va umumiy jami. Tuzish — faqat DOCTOR */
export function PlansTab({ patientId, canEdit }: { patientId: number; canEdit: boolean }) {
  const { message } = App.useApp();
  const plans = usePatientPlans(patientId);
  const visits = usePatientVisits(patientId, canEdit);
  const services = useServices({});
  const createPlan = useCreatePlan(patientId);
  const updatePlan = useUpdatePlan(patientId);
  const addItem = useAddPlanItem(patientId);
  const updateItem = useUpdatePlanItem(patientId);

  const [createOpen, setCreateOpen] = useState(false);
  const [itemFor, setItemFor] = useState<TreatmentPlan | null>(null);
  const [doneFor, setDoneFor] = useState<{ plan: TreatmentPlan; item: PlanItem } | null>(null);
  const [doneVisit, setDoneVisit] = useState<number | undefined>();
  const [planForm] = Form.useForm<{ title: string; note?: string } & ItemForm>();
  const [itemForm] = Form.useForm<ItemForm>();

  const serviceOptions = (services.data ?? []).map((s) => ({
    value: s.id,
    label: `${s.code ? `${s.code} · ` : ''}${s.name} — ${s.price.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`,
  }));
  const run = async (p: Promise<unknown>, ok?: string) => {
    try {
      await p;
      if (ok) message.success(ok);
      return true;
    } catch (e) {
      message.error(getErrorMessage(e));
      return false;
    }
  };

  const itemFields = (
    <>
      <Form.Item
        name="serviceId"
        label="Xizmat"
        rules={[{ required: true, message: 'Xizmatni tanlang' }]}
      >
        <Select
          showSearch
          optionFilterProp="label"
          loading={services.isPending}
          options={serviceOptions}
          placeholder="Nomi yoki kodi"
        />
      </Form.Item>
      <Flex gap={12} wrap>
        <Form.Item name="toothNumber" label="Tish (FDI)" style={{ minWidth: 120 }}>
          <Select
            allowClear
            showSearch
            placeholder="Ixtiyoriy"
            options={ALL_TEETH.map((t) => ({ value: t, label: String(t) }))}
          />
        </Form.Item>
        <Form.Item name="stage" label="Bosqich" rules={[{ required: true }]}>
          <InputNumber min={1} max={10} precision={0} />
        </Form.Item>
        <Form.Item name="quantity" label="Miqdor" rules={[{ required: true }]}>
          <InputNumber min={1} max={32} precision={0} />
        </Form.Item>
      </Flex>
      <Form.Item name="note" label="Izoh">
        <Input maxLength={500} />
      </Form.Item>
    </>
  );

  const itemDto = (v: ItemForm) => ({
    serviceId: v.serviceId,
    toothNumber: v.toothNumber,
    stage: v.stage,
    quantity: v.quantity,
    note: v.note?.trim() || undefined,
  });

  const planCard = (plan: TreatmentPlan) => {
    const editable = canEdit && plan.status === 'ACTIVE';
    const stages = [...new Set(plan.items.map((i) => i.stage))].sort((a, b) => a - b);
    return (
      <Card
        key={plan.id}
        size="small"
        title={
          <Flex gap={8} align="center" wrap>
            <span>{plan.title}</span>
            <Tag color={PLAN_STATUS_MAP[plan.status].color}>
              {PLAN_STATUS_MAP[plan.status].label}
            </Tag>
            <Typography.Text type="secondary" style={{ fontWeight: 400 }}>
              {plan.doctor.fullName} · {dayjs(plan.createdAt).format('DD.MM.YYYY')}
            </Typography.Text>
          </Flex>
        }
        extra={
          editable && (
            <Flex gap={8}>
              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={() => {
                  itemForm.setFieldsValue({ stage: Math.max(1, ...stages), quantity: 1 });
                  setItemFor(plan);
                }}
              >
                Band
              </Button>
              <Popconfirm
                title="Reja yakunlansinmi?"
                description="Yakunlangan reja faqat o'qiladi."
                okText="Yakunlash"
                cancelText="Yopish"
                onConfirm={() =>
                  run(
                    updatePlan.mutateAsync({ id: plan.id, dto: { status: 'COMPLETED' } }),
                    'Reja yakunlandi',
                  )
                }
              >
                <Button size="small">Yakunlash</Button>
              </Popconfirm>
              <Popconfirm
                title="Reja bekor qilinsinmi?"
                okText="Bekor qilish"
                okButtonProps={{ danger: true }}
                cancelText="Yopish"
                onConfirm={() =>
                  run(
                    updatePlan.mutateAsync({ id: plan.id, dto: { status: 'CANCELLED' } }),
                    'Reja bekor qilindi',
                  )
                }
              >
                <Button size="small" danger>
                  Bekor
                </Button>
              </Popconfirm>
            </Flex>
          )
        }
      >
        {plan.note && <Typography.Paragraph type="secondary">{plan.note}</Typography.Paragraph>}
        {stages.map((stage) => {
          const items = plan.items.filter((i) => i.stage === stage);
          return (
            <div key={stage} style={{ marginBottom: 12 }}>
              <Flex justify="space-between" style={{ marginBottom: 4 }}>
                <Typography.Text strong>{stage}-bosqich</Typography.Text>
                <Typography.Text>
                  Bosqich jami: <MoneyText amount={sum(items)} bold />
                </Typography.Text>
              </Flex>
              <Table<PlanItem>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={items}
                scroll={{ x: 'max-content' }}
                rowClassName={(i) => (i.status === 'CANCELLED' ? 'plan-item-cancelled' : '')}
                columns={[
                  {
                    title: 'Xizmat',
                    dataIndex: 'serviceName',
                    render: (n: string, i) => (
                      <Typography.Text delete={i.status === 'CANCELLED'}>
                        {n}
                        {i.note && <Typography.Text type="secondary"> · {i.note}</Typography.Text>}
                      </Typography.Text>
                    ),
                  },
                  {
                    title: 'Tish',
                    dataIndex: 'toothNumber',
                    width: 60,
                    render: (t: number | null) => t ?? '—',
                  },
                  { title: 'Miqdor', dataIndex: 'quantity', width: 70, align: 'right' },
                  {
                    title: 'Narx',
                    dataIndex: 'unitPrice',
                    align: 'right',
                    render: (n: number) => <MoneyText amount={n} />,
                  },
                  {
                    title: 'Summa',
                    dataIndex: 'amount',
                    align: 'right',
                    render: (n: number) => <MoneyText amount={n} />,
                  },
                  {
                    title: 'Holat',
                    dataIndex: 'status',
                    width: 120,
                    render: (s: PlanItem['status']) => (
                      <Tag color={PLAN_ITEM_STATUS_MAP[s].color}>
                        {PLAN_ITEM_STATUS_MAP[s].label}
                      </Tag>
                    ),
                  },
                  ...(editable
                    ? [
                        {
                          key: 'act',
                          width: 48,
                          render: (_: unknown, i: PlanItem) =>
                            i.status === 'CANCELLED' ? null : (
                              <Dropdown
                                trigger={['click']}
                                menu={{
                                  items: [
                                    ...(i.status === 'PLANNED'
                                      ? [{ key: 'done', label: 'Bajarildi' }]
                                      : []),
                                    ...(i.status === 'DONE'
                                      ? [{ key: 'planned', label: 'Rejaga qaytarish' }]
                                      : []),
                                    { key: 'cancel', label: 'Bekor qilish', danger: true },
                                  ],
                                  onClick: ({ key }) => {
                                    if (key === 'done') {
                                      setDoneVisit(undefined);
                                      setDoneFor({ plan, item: i });
                                    } else {
                                      void run(
                                        updateItem.mutateAsync({
                                          id: plan.id,
                                          itemId: i.id,
                                          dto: {
                                            status: key === 'cancel' ? 'CANCELLED' : 'PLANNED',
                                          },
                                        }),
                                      );
                                    }
                                  },
                                }}
                              >
                                <Button
                                  type="text"
                                  size="small"
                                  aria-label="Band amallari"
                                  icon={<MoreOutlined />}
                                />
                              </Dropdown>
                            ),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          );
        })}
        {!plan.items.length && <Typography.Text type="secondary">Bandlar yo'q</Typography.Text>}
        <Flex justify="end">
          <Typography.Text style={{ fontSize: 16 }}>
            Umumiy jami: <MoneyText amount={plan.total} bold />
          </Typography.Text>
        </Flex>
      </Card>
    );
  };

  return (
    <TabState query={plans}>
      {() => (
        <Flex vertical gap={16}>
          {canEdit && (
            <Flex justify="end">
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  planForm.resetFields();
                  planForm.setFieldsValue({ stage: 1, quantity: 1 });
                  setCreateOpen(true);
                }}
              >
                Yangi reja
              </Button>
            </Flex>
          )}
          {plans.data?.length ? (
            plans.data.map(planCard)
          ) : (
            <Empty description="Davolash rejasi tuzilmagan" />
          )}

          <Modal
            open={createOpen}
            title="Yangi davolash rejasi"
            okText="Tuzish"
            cancelText="Bekor qilish"
            confirmLoading={createPlan.isPending}
            onOk={() => planForm.submit()}
            onCancel={() => setCreateOpen(false)}
            destroyOnHidden
          >
            <Form
              form={planForm}
              layout="vertical"
              onFinish={async (v) => {
                const ok = await run(
                  createPlan.mutateAsync({
                    title: v.title.trim(),
                    note: v.note?.trim() || undefined,
                    items: [itemDto(v)],
                  }),
                  'Reja tuzildi',
                );
                if (ok) setCreateOpen(false);
              }}
            >
              <Form.Item
                name="title"
                label="Reja nomi"
                rules={[{ required: true, min: 2, message: 'Kamida 2 belgi' }]}
              >
                <Input maxLength={200} placeholder="Masalan: Pastki jag'ni davolash" />
              </Form.Item>
              <Form.Item name="note" label="Izoh">
                <Input.TextArea rows={2} maxLength={2000} />
              </Form.Item>
              <Typography.Text type="secondary">
                Birinchi band (keyin yana qo'shiladi):
              </Typography.Text>
              {itemFields}
            </Form>
          </Modal>

          <Modal
            open={itemFor !== null}
            title={`Band qo'shish — ${itemFor?.title ?? ''}`}
            okText="Qo'shish"
            cancelText="Bekor qilish"
            confirmLoading={addItem.isPending}
            onOk={() => itemForm.submit()}
            onCancel={() => setItemFor(null)}
            destroyOnHidden
          >
            <Form
              form={itemForm}
              layout="vertical"
              onFinish={async (v) => {
                if (!itemFor) return;
                const ok = await run(addItem.mutateAsync({ id: itemFor.id, dto: itemDto(v) }));
                if (ok) setItemFor(null);
              }}
            >
              {itemFields}
            </Form>
          </Modal>

          <Modal
            open={doneFor !== null}
            title={`Bajarildi: ${doneFor?.item.serviceName ?? ''}`}
            okText="Saqlash"
            cancelText="Bekor qilish"
            confirmLoading={updateItem.isPending}
            onCancel={() => setDoneFor(null)}
            onOk={async () => {
              if (!doneFor) return;
              const ok = await run(
                updateItem.mutateAsync({
                  id: doneFor.plan.id,
                  itemId: doneFor.item.id,
                  dto: { status: 'DONE', ...(doneVisit && { visitId: doneVisit }) },
                }),
              );
              if (ok) setDoneFor(null);
            }}
            destroyOnHidden
          >
            <Typography.Paragraph>Qaysi tashrifda bajarildi? (ixtiyoriy)</Typography.Paragraph>
            <Select
              allowClear
              style={{ width: '100%' }}
              placeholder="Tashrifni tanlang"
              value={doneVisit}
              onChange={setDoneVisit}
              loading={visits.isPending}
              options={(visits.data ?? []).map((v) => ({
                value: v.id,
                label: `${dayjs(v.startedAt).format('DD.MM.YYYY HH:mm')} · ${v.doctor.fullName}${v.diagnosis ? ` · ${v.diagnosis}` : ''}`,
              }))}
            />
          </Modal>
        </Flex>
      )}
    </TabState>
  );
}
