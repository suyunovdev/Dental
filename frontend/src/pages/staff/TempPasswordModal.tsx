import { Alert, App, Button, Input, Modal, Space } from 'antd';
import { CopyOutlined } from '@ant-design/icons';

interface Props {
  /** Ko'rsatiladigan parol. `null` bo'lsa modal yopiq. Yopilgach parol hech qayerda qolmaydi. */
  password: string | null;
  fullName?: string;
  onClose: () => void;
}

/** Vaqtinchalik parol faqat bir marta ko'rsatiladi (T-24, 3-band). */
export default function TempPasswordModal({ password, fullName, onClose }: Props) {
  const { message } = App.useApp();

  const copy = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      message.success('Nusxa olindi');
    } catch {
      message.error("Nusxa olib bo'lmadi, qo'lda belgilab oling");
    }
  };

  return (
    <Modal
      open={password !== null}
      title="Vaqtinchalik parol"
      onCancel={onClose}
      footer={
        <Button type="primary" onClick={onClose}>
          Yozib oldim, yopish
        </Button>
      }
      maskClosable={false}
      destroyOnHidden
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        <Alert
          type="warning"
          showIcon
          title="Parol faqat hozir ko'rsatiladi"
          description={`${fullName ?? 'Xodim'} birinchi kirganda parolni almashtiradi. Oynani yopgach parolni qayta ko'rib bo'lmaydi.`}
        />
        <Space.Compact style={{ width: '100%' }}>
          <Input
            value={password ?? ''}
            readOnly
            style={{ fontFamily: 'monospace', fontSize: 16 }}
          />
          <Button icon={<CopyOutlined />} onClick={copy}>
            Nusxa olish
          </Button>
        </Space.Compact>
      </Space>
    </Modal>
  );
}
