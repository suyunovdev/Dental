import { Layout } from 'antd';
import { Outlet } from 'react-router';

/** Menyusiz sahifalar uchun (masalan, /dev/components). */
export default function BlankLayout() {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Content style={{ padding: 24 }}>
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
