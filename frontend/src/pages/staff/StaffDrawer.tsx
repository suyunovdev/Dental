import { useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  ColorPicker,
  Drawer,
  Flex,
  Form,
  Input,
  InputNumber,
  Space,
} from 'antd';
import type { Color } from 'antd/es/color-picker';
import axios from 'axios';
import type { Role } from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import {
  generateTempPassword,
  useCreateUser,
  useUpdateUser,
  type CreateUserDto,
  type User,
} from '@/api/users';
import { PhoneInput } from '@/components/PhoneInput';
import { DOCTOR_PALETTE, ROLE_MAP } from '@/lib/labels';

interface FormValues {
  fullName: string;
  username: string;
  password: string;
  roles: Role[];
  phone?: string;
  specialty?: string;
  color?: string | Color;
  sharePercent?: number;
}

interface Props {
  open: boolean;
  /** `null` — yangi xodim, aks holda tahrirlash. */
  user: User | null;
  onClose: () => void;
  /** Yangi xodim yaratilgach: vaqtinchalik parolni bir marta ko'rsatish uchun. */
  onCreated: (user: User, password: string) => void;
}

const ROLE_OPTIONS = (Object.keys(ROLE_MAP) as Role[]).map((role) => ({
  value: role,
  label: ROLE_MAP[role].label,
}));

const colorToHex = (c: FormValues['color']) =>
  c == null ? null : typeof c === 'string' ? c : c.toHexString().toUpperCase();

export default function StaffDrawer({ open, user, onClose, onCreated }: Props) {
  const [form] = Form.useForm<FormValues>();
  const create = useCreateUser();
  const update = useUpdateUser();
  const [error, setError] = useState<string | null>(null);
  const roles = Form.useWatch('roles', form) ?? [];
  const isDoctor = roles.includes('DOCTOR');
  const isEdit = user !== null;
  const saving = create.isPending || update.isPending;

  const onFinish = async (values: FormValues) => {
    setError(null);
    const doctor = values.roles.includes('DOCTOR');
    // Bo'sh satr — maydonni tozalash (backend uni null qiladi); shifokor bo'lmasa
    // mutaxassislik, rang va ulushni backend o'zi tozalaydi
    const common = {
      fullName: values.fullName.trim(),
      roles: values.roles,
      phone: values.phone || '',
      specialty: doctor ? values.specialty?.trim() || '' : undefined,
      color: doctor ? (colorToHex(values.color) ?? undefined) : undefined,
      sharePercent: doctor ? values.sharePercent : undefined,
    };
    try {
      if (isEdit) {
        await update.mutateAsync({ id: user.id, dto: common });
        onClose();
      } else {
        const dto: CreateUserDto = {
          ...common,
          username: values.username.trim().toLowerCase(),
          password: values.password,
        };
        const created = await create.mutateAsync(dto);
        onCreated(created, values.password);
      }
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.data?.code === 'CONFLICT') {
        form.setFields([{ name: 'username', errors: ['Bu login band, boshqasini tanlang'] }]);
        return;
      }
      setError(getErrorMessage(e));
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? 'Xodimni tahrirlash' : 'Yangi xodim'}
      size={480}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (!visible) return;
        setError(null);
        form.setFieldsValue(
          user
            ? {
                fullName: user.fullName,
                roles: user.roles,
                phone: user.phone ?? undefined,
                specialty: user.specialty ?? undefined,
                color: user.color ?? undefined,
                sharePercent: user.sharePercent ?? undefined,
              }
            : { roles: [], password: generateTempPassword() },
        );
      }}
      footer={
        <Flex justify="end" gap={8}>
          <Button onClick={onClose}>Bekor qilish</Button>
          <Button type="primary" loading={saving} onClick={() => form.submit()}>
            Saqlash
          </Button>
        </Flex>
      }
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Form<FormValues> form={form} layout="vertical" onFinish={onFinish} disabled={saving}>
        <Form.Item
          name="fullName"
          label="F.I.Sh."
          rules={[{ required: true, whitespace: true, message: 'F.I.Sh. ni kiriting' }]}
        >
          <Input placeholder="Aliyev Jasur Anvarovich" />
        </Form.Item>

        {!isEdit && (
          <>
            <Form.Item
              name="username"
              label="Login"
              rules={[
                { required: true, message: 'Loginni kiriting' },
                {
                  pattern: /^[a-zA-Z0-9_.]{3,32}$/,
                  message: '3–32 belgi: lotin harflari, raqam, _ yoki .',
                },
              ]}
            >
              <Input autoComplete="off" placeholder="dr_jasur" />
            </Form.Item>
            <Form.Item label="Vaqtinchalik parol" required>
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item
                  name="password"
                  noStyle
                  rules={[
                    { required: true, message: 'Parolni kiriting yoki yarating' },
                    { min: 8, message: 'Kamida 8 belgi' },
                  ]}
                >
                  <Input style={{ fontFamily: 'monospace' }} autoComplete="new-password" />
                </Form.Item>
                <Button onClick={() => form.setFieldValue('password', generateTempPassword())}>
                  Yaratish
                </Button>
              </Space.Compact>
            </Form.Item>
          </>
        )}

        <Form.Item
          name="roles"
          label="Rollar"
          rules={[{ required: true, type: 'array', min: 1, message: 'Kamida bitta rol tanlang' }]}
        >
          <Checkbox.Group options={ROLE_OPTIONS} style={{ display: 'grid', gap: 8 }} />
        </Form.Item>

        <Form.Item name="phone" label="Telefon">
          <PhoneInput />
        </Form.Item>

        {isDoctor && (
          <>
            <Form.Item name="specialty" label="Mutaxassislik">
              <Input placeholder="Terapevt" />
            </Form.Item>
            <Form.Item
              name="color"
              label="Taqvimdagi rang"
              rules={[{ required: true, message: 'Rang tanlang' }]}
            >
              <ColorPicker
                disabledAlpha
                showText
                presets={[
                  { label: 'Shifokor palitrasi', colors: DOCTOR_PALETTE.map((c) => c.color) },
                ]}
              />
            </Form.Item>
            <Form.Item
              name="sharePercent"
              label="Ulush foizi"
              rules={[{ required: true, message: 'Ulush foizini kiriting' }]}
            >
              <InputNumber min={0} max={100} precision={0} suffix="%" style={{ width: 160 }} />
            </Form.Item>
          </>
        )}
      </Form>
    </Drawer>
  );
}
