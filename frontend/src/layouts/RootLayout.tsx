import { Button, Flex, Layout, Typography } from 'antd';
import { LogoutOutlined } from '@ant-design/icons';
import { Link, Outlet } from 'react-router';
import { useAuth } from '@/auth/useAuth';

/** Vaqtinchalik qobiq. T-21 da chap menyu bilan MainLayout ga almashadi. */
export default function RootLayout() {
  const { user, logout } = useAuth();
  // Chiqqandan keyin RequireAuth o'zi /login ga o'tkazadi
  const onLogout = () => void logout();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header
        style={{ paddingInline: 24, borderBottom: '1px solid var(--ant-color-border-secondary)' }}
      >
        <Flex justify="space-between" align="center" style={{ height: '100%' }}>
          <Link to="/">
            <Typography.Text strong style={{ fontSize: 18 }}>
              Dental
            </Typography.Text>
          </Link>
          {user && (
            <Flex align="center" gap={12}>
              <Typography.Text>{user.fullName}</Typography.Text>
              <Button icon={<LogoutOutlined />} onClick={onLogout}>
                Chiqish
              </Button>
            </Flex>
          )}
        </Flex>
      </Layout.Header>
      <Layout.Content style={{ padding: 24, maxWidth: 1200, width: '100%', margin: '0 auto' }}>
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
