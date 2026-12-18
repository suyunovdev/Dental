import { useState } from 'react';
import { Alert, App, Button, Flex, Input, Modal, Typography } from 'antd';
import { paymentErrorMessage, useRefund, type Payment } from '@/api/payments';
import { MoneyInput } from '@/components';
import { PAYMENT_METHOD_MAP } from '@/lib/labels';
import { formatMoney } from '@/lib/format';

/** Qaytarish (T-50, 5-band) — faqat ADMIN. Summa ≤ qaytarilmagan qism, sabab majburiy */
export function RefundModal({
  payment,
  onClose,
}: {
  payment: Payment | null;
  onClose: () => void;
}) {
  return (
    <Modal
      open={payment !== null}
      title="Pulni qaytarish"
      footer={null}
      onCancel={onClose}
      destroyOnHidden
    >
      {payment && <RefundForm key={payment.id} payment={payment} onClose={onClose} />}
    </Modal>
  );
}

function RefundForm({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const { message } = App.useApp();
  const refund = useRefund();
  const max = payment.amount - payment.refundedAmount;
  const [amount, setAmount] = useState<number | null>(max);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ok = !!amount && amount >= 1 && amount <= max && reason.trim().length >= 3;

  const submit = async () => {
    setError(null);
    try {
      await refund.mutateAsync({ id: payment.id, amount: amount!, reason: reason.trim() });
      message.success('Qaytarish yozildi');
      onClose();
    } catch (e) {
      setError(paymentErrorMessage(e));
    }
  };

  return (
    <Flex vertical gap={12}>
      <Typography.Text>
        {payment.patient.fullName} · to'lov №{String(payment.id).padStart(6, '0')} ·{' '}
        {formatMoney(payment.amount)} ({PAYMENT_METHOD_MAP[payment.method].label})
      </Typography.Text>
      <Typography.Text type="secondary">
        Pul xuddi shu usulda qaytariladi. Qaytarilmagan qism: {formatMoney(max)}
      </Typography.Text>
      {error && <Alert type="error" showIcon title={error} />}
      <MoneyInput
        value={amount ?? undefined}
        onChange={setAmount}
        min={1}
        max={max}
        style={{ width: '100%' }}
      />
      <Input.TextArea
        rows={2}
        placeholder="Sabab (majburiy, kamida 3 belgi)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={300}
      />
      <Flex justify="end" gap={8}>
        <Button onClick={onClose}>Bekor qilish</Button>
        <Button type="primary" danger disabled={!ok} loading={refund.isPending} onClick={submit}>
          Qaytarish
        </Button>
      </Flex>
    </Flex>
  );
}
