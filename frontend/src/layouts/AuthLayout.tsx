import { Card, Flex, Typography } from 'antd';
import { Outlet } from 'react-router';

export default function AuthLayout() {
  return (
    <Flex
      justify="center"
      align="center"
      style={{ minHeight: '100vh', padding: 16, background: 'var(--ant-color-bg-layout)' }}
    >
      <Card style={{ width: '100%', maxWidth: 400 }}>
        <Typography.Title level={3} style={{ textAlign: 'center', marginTop: 0 }}>
          Dental
        </Typography.Title>
        <Outlet />
      </Card>
    </Flex>
  );
}
