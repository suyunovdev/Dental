import { Card, Flex, Typography } from 'antd';
import { Outlet } from 'react-router';
import { Logo, ThemeSwitch } from '@/components';

export default function AuthLayout() {
  return (
    <Flex
      justify="center"
      align="center"
      style={{
        position: 'relative',
        minHeight: '100vh',
        padding: 16,
        background: 'var(--ant-color-bg-layout)',
      }}
    >
      <div style={{ position: 'absolute', top: 12, right: 12 }}>
        <ThemeSwitch />
      </div>
      <Card style={{ width: '100%', maxWidth: 400 }}>
        <Flex vertical align="center" gap={10} style={{ marginBottom: 20 }}>
          <Logo size={56} />
          <Typography.Title level={3} style={{ margin: 0 }}>
            Dental
          </Typography.Title>
        </Flex>
        <Outlet />
      </Card>
    </Flex>
  );
}
