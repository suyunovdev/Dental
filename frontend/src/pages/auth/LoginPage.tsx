import { useState } from 'react';
import { Alert, Button, Form, Input } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { getErrorMessage } from '@/api/client';
import { useAuth } from '@/auth/useAuth';
import { homePathFor, safeNext } from '@/auth/redirect';
import FullScreenSpin from '@/components/FullScreenSpin';

interface LoginForm {
  username: string;
  password: string;
}

export default function LoginPage() {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') return <FullScreenSpin />;
  if (status === 'authenticated' && user) {
    return <Navigate to={next ?? homePathFor(user.roles)} replace />;
  }

  const onFinish = async (values: LoginForm) => {
    setSubmitting(true);
    setError(null);
    try {
      const me = await login({ username: values.username.trim(), password: values.password });
      navigate(me.mustChangePassword ? '/change-password' : (next ?? homePathFor(me.roles)), {
        replace: true,
      });
    } catch (e) {
      setError(getErrorMessage(e));
      setSubmitting(false);
    }
  };

  return (
    <Form<LoginForm>
      layout="vertical"
      onFinish={onFinish}
      requiredMark={false}
      disabled={submitting}
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Form.Item
        name="username"
        label="Login"
        rules={[{ required: true, whitespace: true, message: 'Loginni kiriting' }]}
      >
        <Input prefix={<UserOutlined />} autoComplete="username" autoFocus />
      </Form.Item>
      <Form.Item
        name="password"
        label="Parol"
        rules={[{ required: true, message: 'Parolni kiriting' }]}
      >
        <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
      </Form.Item>
      <Button type="primary" htmlType="submit" block loading={submitting}>
        Kirish
      </Button>
    </Form>
  );
}
