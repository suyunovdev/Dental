import { Layout } from 'antd';
import { Outlet } from 'react-router';

/** Vaqtinchalik qobiq. T-21 da menyu va header bilan MainLayout ga almashadi. */
export default function RootLayout() {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Content style={{ padding: 24, maxWidth: 1200, width: '100%', margin: '0 auto' }}>
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
