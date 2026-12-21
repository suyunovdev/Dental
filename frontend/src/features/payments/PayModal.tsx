import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Flex,
  Form,
  Input,
  Modal,
  Radio,
  Result,
  Segmented,
  Skeleton,
  Table,
  Typography,
} from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import dayjs from '@/lib/dayjs';
import { formatPhone } from '@/lib/format';
import { getErrorMessage } from '@/api/client';
import {
  fetchReceipt,
  paymentErrorMessage,
  useCreatePayment,
  useDiscount,
  useVisitBill,
  type Payment,
  type PaymentMethod,
} from '@/api/payments';
import { useAuth } from '@/auth/useAuth';
import { ErrorState, MoneyInput, MoneyText } from '@/components';
import { PAYMENT_METHOD_MAP } from '@/lib/labels';
import { printReceipt } from './receipt';

interface Props {
  visitId: number | null;
  onClose: () => void;
}

const METHODS: PaymentMethod[] = ['CASH', 'CARD', 'TRANSFER'];

/**
 * To'lov oynasi (T-50, 2–3-band). Har ochilishda yangi Idempotency-Key (crypto.randomUUID),
 * qayta urinishda xuddi shu kalit ketadi — ikki marta bosish ikkinchi to'lov yaratmaydi.
 */
export function PayModal({ visitId, onClose }: Props) {
  return (
    <Modal
      open={visitId !== null}
      title="To'lov qabul qilish"
      footer={null}
      onCancel={onClose}
      destroyOnHidden
      width={640}
    >
      {visitId !== null && <PayForm key={visitId} visitId={visitId} onClose={onClose} />}
    </Modal>
  );
}

function PayForm({ visitId, onClose }: { visitId: number; onClose: () => void }) {
  const { message } = App.useApp();
  const { user } = useAuth();
  const isAdmin = !!user?.roles.includes('ADMIN');
  const bill = useVisitBill(visitId);
  const pay = useCreatePayment();
  const discount = useDiscount();
  // Oyna (komponent) umri davomida bitta kalit
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');
  // Qolgan qarz to'lov paytidagi hisobdan olinadi (keyin hisob qayta yuklanadi — ikki marta ayirilmasin)
  const [done, setDone] = useState<{ payment: Payment; debtLeft: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [printing, setPrinting] = useState(false);

  if (bill.isPending) return <Skeleton active paragraph={{ rows: 6 }} />;
  if (bill.isError || !bill.data)
    return <ErrorState message={getErrorMessage(bill.error)} onRetry={() => bill.refetch()} />;
  const b = bill.data;
  const value = amount ?? b.debt;

  const print = async (paymentId: number) => {
    setPrinting(true);
    try {
      printReceipt(await fetchReceipt(paymentId));
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setPrinting(false);
    }
  };

  const submit = async () => {
    setError(null);
    if (!value || value < 1 || value > b.debt) {
      setError(`Summa 1 dan ${b.debt.toLocaleString('ru-RU')} so'mgacha bo'lishi kerak`);
      return;
    }
    try {
      const p = await pay.mutateAsync({
        idempotencyKey,
        visitId,
        amount: value,
        method,
        note: note.trim() || undefined,
      });
      setDone({ payment: p, debtLeft: b.debt - p.amount });
      message.success("To'lov qabul qilindi");
    } catch (e) {
      setError(paymentErrorMessage(e));
    }
  };

  if (done) {
    return (
      <Result
        status="success"
        title={`${done.payment.amount.toLocaleString('ru-RU')} so'm qabul qilindi`}
        subTitle={`${b.patient.fullName} · ${PAYMENT_METHOD_MAP[done.payment.method].label} · qolgan qarz ${done.debtLeft.toLocaleString('ru-RU')} so'm`}
        extra={[
          <Button
            key="p"
            type="primary"
            icon={<PrinterOutlined />}
            loading={printing}
            onClick={() => print(done.payment.id)}
          >
            Chek chiqarish
          </Button>,
          <Button key="c" onClick={onClose}>
            Yopish
          </Button>,
        ]}
      />
    );
  }

  return (
    <Flex vertical gap={12}>
      <Descriptions size="small" column={1}>
        <Descriptions.Item label="Bemor">
          {b.patient.fullName} · {formatPhone(b.patient.phone)}
        </Descriptions.Item>
        <Descriptions.Item label="Shifokor">{b.doctor.fullName}</Descriptions.Item>
        {b.completedAt && (
          <Descriptions.Item label="Tashrif">
            {dayjs(b.completedAt).format('DD.MM.YYYY HH:mm')}
          </Descriptions.Item>
        )}
      </Descriptions>
      <Table
        rowKey="id"
        size="small"
        pagination={false}
        dataSource={b.lines}
        columns={[
          {
            title: 'Xizmat',
            dataIndex: 'serviceName',
            render: (n: string, l) => `${n}${l.toothNumber ? ` (tish ${l.toothNumber})` : ''}`,
          },
          { title: 'Miqdor', dataIndex: 'quantity', align: 'right', width: 70 },
          {
            title: 'Summa',
            dataIndex: 'amount',
            align: 'right',
            render: (n: number) => <MoneyText amount={n} />,
          },
        ]}
      />
      <Flex justify="space-between" align="start" wrap gap={12}>
        <div>
          {b.canDiscount && (
            <Button onClick={() => setDiscountOpen(true)}>
              {b.discountAmount ? "Chegirmani o'zgartirish" : 'Chegirma'}
            </Button>
          )}
        </div>
        <Descriptions size="small" column={1} style={{ minWidth: 260 }}>
          <Descriptions.Item label="Jami">
            <MoneyText amount={b.subtotal} />
          </Descriptions.Item>
          {b.discountAmount > 0 && (
            <Descriptions.Item
              label={`Chegirma${b.discountReason ? ` (${b.discountReason})` : ''}`}
            >
              <MoneyText amount={-b.discountAmount} />
            </Descriptions.Item>
          )}
          <Descriptions.Item label="To'lanadi">
            <MoneyText amount={b.total} />
          </Descriptions.Item>
          <Descriptions.Item label="To'langan">
            <MoneyText amount={b.paid} />
          </Descriptions.Item>
          <Descriptions.Item label="Qarz">
            <MoneyText amount={b.debt} bold />
          </Descriptions.Item>
        </Descriptions>
      </Flex>

      {b.debt <= 0 ? (
        <Alert type="success" showIcon title="Bu tashrif to'liq to'langan" />
      ) : (
        <Form layout="vertical" onFinish={submit} disabled={pay.isPending}>
          {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
          <Flex gap={12} wrap>
            <Form.Item
              label="Summa"
              required
              style={{ flex: 1, minWidth: 200 }}
              extra={`Maksimum — qarz: ${b.debt.toLocaleString('ru-RU')} so'm`}
            >
              <MoneyInput
                value={value}
                onChange={setAmount}
                min={1}
                max={b.debt}
                style={{ width: '100%' }}
                autoFocus
              />
            </Form.Item>
            <Form.Item label="Usul" required>
              <Radio.Group
                optionType="button"
                buttonStyle="solid"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                options={METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_MAP[m].label }))}
              />
            </Form.Item>
          </Flex>
          <Form.Item label="Izoh">
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </Form.Item>
          <Flex justify="end" gap={8}>
            <Button onClick={onClose}>Bekor qilish</Button>
            <Button type="primary" htmlType="submit" loading={pay.isPending}>
              {value.toLocaleString('ru-RU')} so'm qabul qilish
            </Button>
          </Flex>
        </Form>
      )}

      {b.payments.length > 0 && (
        <Typography.Text type="secondary">
          Avvalgi to'lovlar:{' '}
          {b.payments
            .map(
              (p) =>
                `${dayjs(p.createdAt).format('DD.MM HH:mm')} ${p.type === 'REFUND' ? '−' : ''}${p.amount.toLocaleString('ru-RU')}`,
            )
            .join(', ')}
        </Typography.Text>
      )}

      <DiscountModal
        open={discountOpen}
        onClose={() => setDiscountOpen(false)}
        subtotal={b.subtotal}
        current={b.discountAmount}
        cashierMax={isAdmin ? null : b.cashierMaxDiscount}
        loading={discount.isPending}
        onSubmit={async (amountValue, reason) => {
          try {
            await discount.mutateAsync({ visitId, amount: amountValue, reason });
            setAmount(null);
            setDiscountOpen(false);
            message.success('Chegirma saqlandi');
          } catch (e) {
            message.error(getErrorMessage(e));
          }
        }}
      />
    </Flex>
  );
}

/** Chegirma: summa yoki foiz + sabab (majburiy). Kassir uchun chegarasi yozib qo'yiladi */
function DiscountModal({
  open,
  onClose,
  subtotal,
  current,
  cashierMax,
  loading,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  subtotal: number;
  current: number;
  cashierMax: number | null;
  loading: boolean;
  onSubmit: (amount: number, reason: string) => void;
}) {
  const [mode, setMode] = useState<'sum' | 'percent'>('sum');
  const [input, setInput] = useState<number | null>(current || null);
  const [reason, setReason] = useState('');
  const amount = mode === 'sum' ? (input ?? 0) : Math.floor((subtotal * (input ?? 0)) / 100);
  const limit = cashierMax ?? subtotal;
  const invalid = amount > limit || reason.trim().length < 3;
  return (
    <Modal
      open={open}
      title="Chegirma"
      okText="Saqlash"
      cancelText="Bekor qilish"
      onCancel={onClose}
      onOk={() => onSubmit(amount, reason.trim())}
      okButtonProps={{ disabled: invalid }}
      confirmLoading={loading}
      destroyOnHidden
    >
      <Flex vertical gap={12}>
        {cashierMax !== null && (
          <Alert
            type="info"
            showIcon
            title={`Kassir xizmatlar summasining 10% igacha chegirma beradi: ${cashierMax.toLocaleString('ru-RU')} so'm`}
          />
        )}
        <Segmented
          value={mode}
          onChange={(v) => {
            setMode(v as 'sum' | 'percent');
            setInput(null);
          }}
          options={[
            { value: 'sum', label: "So'mda" },
            { value: 'percent', label: 'Foizda' },
          ]}
        />
        {mode === 'sum' ? (
          <MoneyInput
            value={input ?? undefined}
            onChange={setInput}
            min={0}
            max={limit}
            style={{ width: '100%' }}
          />
        ) : (
          <MoneyInput
            value={input ?? undefined}
            onChange={setInput}
            min={0}
            max={100}
            addonAfter="%"
            style={{ width: '100%' }}
          />
        )}
        <Typography.Text>
          Chegirma: <MoneyText amount={amount} bold /> · to'lanadi:{' '}
          <MoneyText amount={subtotal - amount} />
        </Typography.Text>
        {amount > limit && <Typography.Text type="danger">Chegara oshdi</Typography.Text>}
        <Input.TextArea
          rows={2}
          placeholder="Sabab (majburiy)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
        />
      </Flex>
    </Modal>
  );
}
