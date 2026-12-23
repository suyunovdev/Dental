import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Flex,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Popconfirm,
  Row,
  Select,
  Skeleton,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Link, useNavigate, useParams } from 'react-router';
import dayjs from '@/lib/dayjs';
import { formatMoney } from '@/lib/format';
import { getErrorMessage } from '@/api/client';
import { useServices } from '@/api/catalog';
import {
  useAddVisitService,
  useCompleteVisit,
  usePatientTeeth,
  useRemoveVisitService,
  useSetTooth,
  useToothHistory,
  useUpdateVisit,
  useVisit,
  type ToothStatus,
  type VisitServiceLine,
} from '@/api/visits';
import { useAuth } from '@/auth/useAuth';
import { ErrorState, MoneyText } from '@/components';
import ToothChart from '@/features/tooth-chart/ToothChart';
import { ALL_TEETH } from '@/features/tooth-chart/fdi';
import { formatPhone } from '@/lib/format';
import { TOOTH_STATUS_MAP } from '@/lib/labels';

/** /visits/:id (T-43, T-41): tashrifni yuritish — tish formulasi, tashxis, xizmatlar, yakunlash */
export default function VisitPage() {
  const id = Number(useParams().id);
  const { user } = useAuth();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const visit = useVisit(id);
  const v = visit.data;
  const editable = !!v && v.status === 'OPEN' && v.doctor.id === user?.id;

  const teeth = usePatientTeeth(v?.patient.id ?? 0, !!v);
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null);
  const history = useToothHistory(v?.patient.id ?? 0, selectedTooth);
  const setTooth = useSetTooth(v?.patient.id ?? 0);
  const [toothStatus, setToothStatus] = useState<ToothStatus>('CARIES');
  const [toothNote, setToothNote] = useState('');

  const update = useUpdateVisit();
  const addService = useAddVisitService();
  const removeService = useRemoveVisitService();
  const complete = useCompleteVisit();
  const services = useServices({});
  const [form] = Form.useForm<{ complaint?: string; diagnosis?: string; note?: string }>();
  const [svcForm] = Form.useForm<{ serviceId: number; toothNumber?: number; quantity: number }>();
  const [svcOpen, setSvcOpen] = useState(false);

  if (visit.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;
  if (visit.isError || !v) {
    return <ErrorState message={getErrorMessage(visit.error)} onRetry={() => visit.refetch()} />;
  }

  const saveNotes = async () => {
    const values = form.getFieldsValue();
    try {
      await update.mutateAsync({
        id,
        dto: {
          complaint: values.complaint ?? '',
          diagnosis: values.diagnosis ?? '',
          note: values.note ?? '',
        },
      });
      message.success('Saqlandi');
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const onAddService = async (values: {
    serviceId: number;
    toothNumber?: number;
    quantity: number;
  }) => {
    try {
      await addService.mutateAsync({ id, dto: values });
      setSvcOpen(false);
      svcForm.resetFields();
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const onSetTooth = async () => {
    if (!selectedTooth) return;
    try {
      await setTooth.mutateAsync({
        toothNumber: selectedTooth,
        status: toothStatus,
        visitId: id,
        note: toothNote.trim() || undefined,
      });
      message.success(`Tish ${selectedTooth}: ${TOOTH_STATUS_MAP[toothStatus].label}`);
      setToothNote('');
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const onComplete = async () => {
    // Avval formadagi o'zgarishlar saqlanadi (tashxis majburiy)
    const values = form.getFieldsValue();
    try {
      if (form.isFieldsTouched()) {
        await update.mutateAsync({
          id,
          dto: {
            complaint: values.complaint ?? '',
            diagnosis: values.diagnosis ?? '',
            note: values.note ?? '',
          },
        });
      }
      await complete.mutateAsync(id);
      message.success('Tashrif yakunlandi');
      navigate('/doctor');
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const columns: ColumnsType<VisitServiceLine> = [
    { title: 'Xizmat', dataIndex: 'serviceName' },
    { title: 'Tish', dataIndex: 'toothNumber', width: 70, render: (t: number | null) => t ?? '—' },
    { title: 'Miqdor', dataIndex: 'quantity', width: 80, align: 'right' },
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
      render: (n: number) => <MoneyText amount={n} bold />,
    },
    ...(editable
      ? [
          {
            key: 'del',
            width: 48,
            render: (_: unknown, line: VisitServiceLine) => (
              <Button
                type="text"
                danger
                aria-label="Xizmatni olib tashlash"
                icon={<DeleteOutlined />}
                loading={removeService.isPending && removeService.variables?.lineId === line.id}
                onClick={() =>
                  removeService
                    .mutateAsync({ id, lineId: line.id })
                    .catch((e: unknown) => message.error(getErrorMessage(e)))
                }
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <Flex vertical gap={16}>
      <Card size="small">
        <Flex justify="space-between" align="start" wrap gap={12}>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>
              <Link to={`/patients/${v.patient.id}`}>{v.patient.fullName}</Link>
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatPhone(v.patient.phone)}
              {v.patient.birthDate &&
                ` · ${dayjs().diff(dayjs(v.patient.birthDate), 'year')} yosh`}{' '}
              · {v.doctor.fullName} · {dayjs(v.startedAt).format('DD.MM.YYYY HH:mm')}
            </Typography.Text>
          </div>
          <Tag color={v.status === 'OPEN' ? 'processing' : 'success'}>
            {v.status === 'OPEN' ? 'Ochiq' : 'Yakunlangan'}
          </Tag>
        </Flex>
        {v.patient.allergies && (
          <Alert
            type="error"
            showIcon
            style={{ marginTop: 12 }}
            title={`Diqqat! Bemor allergiyasi / muhim kasalligi: ${v.patient.allergies}`}
          />
        )}
        {!editable && v.status === 'OPEN' && (
          <Alert
            type="info"
            showIcon
            style={{ marginTop: 12 }}
            title="Tashrifni faqat uning shifokori yuritadi — siz ko'rish rejimidasiz"
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card title="Tish formulasi" size="small">
            {teeth.isPending ? (
              <Skeleton active />
            ) : teeth.isError ? (
              <ErrorState message={getErrorMessage(teeth.error)} onRetry={() => teeth.refetch()} />
            ) : (
              <ToothChart
                teeth={teeth.data ?? []}
                selected={selectedTooth}
                onSelect={setSelectedTooth}
              />
            )}
            {selectedTooth && (
              <Card size="small" style={{ marginTop: 12 }} title={`Tish ${selectedTooth}`}>
                {editable && (
                  <Flex gap={8} wrap style={{ marginBottom: 12 }}>
                    <Select
                      value={toothStatus}
                      onChange={setToothStatus}
                      style={{ width: 200 }}
                      options={Object.entries(TOOTH_STATUS_MAP).map(([k, m]) => ({
                        value: k,
                        label: `${m.code} · ${m.label}`,
                      }))}
                    />
                    <Input
                      placeholder="Izoh (ixtiyoriy)"
                      value={toothNote}
                      onChange={(e) => setToothNote(e.target.value)}
                      style={{ flex: 1, minWidth: 160 }}
                    />
                    <Button type="primary" loading={setTooth.isPending} onClick={onSetTooth}>
                      Holatni yozish
                    </Button>
                  </Flex>
                )}
                <Typography.Text type="secondary">Tarix</Typography.Text>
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
          </Card>
        </Col>

        <Col xs={24} xl={10}>
          <Card title="Shikoyat va tashxis" size="small">
            <Form
              form={form}
              layout="vertical"
              disabled={!editable}
              initialValues={{
                complaint: v.complaint ?? '',
                diagnosis: v.diagnosis ?? '',
                note: v.note ?? '',
              }}
            >
              <Form.Item name="complaint" label="Shikoyat">
                <Input.TextArea rows={2} maxLength={2000} />
              </Form.Item>
              <Form.Item
                name="diagnosis"
                label="Tashxis"
                required
                tooltip="Yakunlash uchun majburiy"
              >
                <Input.TextArea rows={2} maxLength={2000} />
              </Form.Item>
              <Form.Item name="note" label="Izoh">
                <Input.TextArea rows={2} maxLength={2000} />
              </Form.Item>
              {editable && (
                <Button onClick={saveNotes} loading={update.isPending}>
                  Saqlash
                </Button>
              )}
            </Form>
          </Card>
        </Col>
      </Row>

      <Card
        title="Bajarilgan xizmatlar"
        size="small"
        extra={
          editable && (
            <Button
              icon={<PlusOutlined />}
              onClick={() => {
                svcForm.setFieldsValue({ quantity: 1, toothNumber: selectedTooth ?? undefined });
                setSvcOpen(true);
              }}
            >
              Xizmat qo'shish
            </Button>
          )
        }
      >
        <Table<VisitServiceLine>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={v.services}
          pagination={false}
          locale={{ emptyText: "Xizmat qo'shilmagan" }}
          scroll={{ x: 560 }}
        />
        <Flex justify="end" style={{ marginTop: 12 }}>
          <Descriptions size="small" column={1} style={{ maxWidth: 320 }}>
            <Descriptions.Item label="Jami">
              <MoneyText amount={v.subtotal} />
            </Descriptions.Item>
            {v.discountAmount > 0 && (
              <Descriptions.Item label="Chegirma">
                <MoneyText amount={-v.discountAmount} />
              </Descriptions.Item>
            )}
            <Descriptions.Item label="To'lanadi">
              <MoneyText amount={v.total} bold />
            </Descriptions.Item>
          </Descriptions>
        </Flex>
        {editable && (
          <Flex justify="end" style={{ marginTop: 12 }}>
            <Popconfirm
              title="Tashrif yakunlansinmi?"
              description="Yakunlangandan keyin bajarilgan xizmatlar va narxlar o'zgarmaydi, summa kassaga qarz sifatida o'tadi."
              okText="Ha, yakunlash"
              cancelText="Yopish"
              onConfirm={onComplete}
            >
              <Button type="primary" size="large" loading={complete.isPending}>
                Tashrifni yakunlash
              </Button>
            </Popconfirm>
          </Flex>
        )}
      </Card>

      <Modal
        open={svcOpen}
        title="Xizmat qo'shish"
        okText="Qo'shish"
        cancelText="Yopish"
        onOk={() => svcForm.submit()}
        onCancel={() => setSvcOpen(false)}
        confirmLoading={addService.isPending}
        destroyOnHidden
      >
        <Form form={svcForm} layout="vertical" onFinish={onAddService}>
          <Form.Item
            name="serviceId"
            label="Xizmat"
            rules={[{ required: true, message: 'Xizmatni tanlang' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              loading={services.isPending}
              placeholder="Nomi yoki kodi"
              options={(services.data ?? []).map((s) => ({
                value: s.id,
                label: `${s.code ? `${s.code} · ` : ''}${s.name} — ${formatMoney(s.price)}`,
              }))}
            />
          </Form.Item>
          <Flex gap={12}>
            <Form.Item name="toothNumber" label="Tish (FDI)" style={{ flex: 1 }}>
              <Select
                allowClear
                showSearch
                placeholder="Ixtiyoriy"
                options={ALL_TEETH.map((t) => ({ value: t, label: String(t) }))}
              />
            </Form.Item>
            <Form.Item name="quantity" label="Miqdor" rules={[{ required: true }]}>
              <InputNumber min={1} max={32} precision={0} />
            </Form.Item>
          </Flex>
        </Form>
      </Modal>
    </Flex>
  );
}
