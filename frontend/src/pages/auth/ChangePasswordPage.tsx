import { useState } from 'react';
import { Alert, App, Button, Form, Input, Typography } from 'antd';
import { useNavigate } from 'react-router';
import { changePassword } from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { useAuth } from '@/auth/useAuth';
import { homePathFor } from '@/auth/redirect';

interface ChangePasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const MIN_PASSWORD_LENGTH = 8;

export default function ChangePasswordPage() {
  const { user, reloadUser, logout } = useAuth();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFinish = async (values: ChangePasswordForm) => {
    setSubmitting(true);
    setError(null);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      const me = await reloadUser();
      message.success('Parol almashtirildi');
      navigate(homePathFor(me.roles), { replace: true });
    } catch (e) {
      setError(getErrorMessage(e));
      setSubmitting(false);
    }
  };

  return (
    <>
      <Typography.Title level={4} style={{ textAlign: 'center' }}>
        Parolni almashtirish
      </Typography.Title>
      {user?.mustChangePassword && (
        <Alert
          type="info"
          showIcon
          title="Ishni boshlashdan oldin o'zingizning parolingizni qo'ying"
          style={{ marginBottom: 16 }}
        />
      )}
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Form<ChangePasswordForm>
        layout="vertical"
        onFinish={onFinish}
        requiredMark={false}
        disabled={submitting}
      >
        <Form.Item
          name="currentPassword"
          label="Joriy parol"
          rules={[{ required: true, message: 'Joriy parolni kiriting' }]}
        >
          <Input.Password autoComplete="current-password" autoFocus />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="Yangi parol"
          rules={[
            { required: true, message: 'Yangi parolni kiriting' },
            {
              min: MIN_PASSWORD_LENGTH,
              message: `Parol kamida ${MIN_PASSWORD_LENGTH} belgidan iborat bo'lsin`,
            },
            {
              validator: (_, value: string | undefined) =>
                value && user && value.toLowerCase() === user.username.toLowerCase()
                  ? Promise.reject(new Error("Parol login bilan bir xil bo'lmasin"))
                  : Promise.resolve(),
            },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="Yangi parolni takrorlang"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: 'Yangi parolni takrorlang' },
            ({ getFieldValue }) => ({
              validator: (_, value: string | undefined) =>
                !value || getFieldValue('newPassword') === value
                  ? Promise.resolve()
                  : Promise.reject(new Error('Parollar mos emas')),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={submitting}>
          Saqlash
        </Button>
        <Button type="link" block onClick={() => void logout()} style={{ marginTop: 8 }}>
          Chiqish
        </Button>
      </Form>
    </>
  );
}
