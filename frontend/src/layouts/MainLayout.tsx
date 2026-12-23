import { useState } from 'react';
import { Alert, Button, Dropdown, Flex, Grid, Layout, Menu, Tag, Typography } from 'antd';
import {
  DownOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from '@ant-design/icons';
import { Link, Outlet, useLocation, useMatches, useNavigate } from 'react-router';
import { activeMenuKey, menuFor } from '@/app/menu';
import { ROLE_MAP } from '@/lib/labels';
import { useAuth } from '@/auth/useAuth';
import HealthBadge from '@/components/HealthBadge';
import { Logo, ThemeSwitch } from '@/components';
import { isClinicTimezone } from '@/lib/timezone';
import type { RouteHandle } from '@/pages/PlaceholderPage';

const SIDER_WIDTH = 240;
const HEADER_HEIGHT = 56;
const WRONG_TIMEZONE = !isClinicTimezone();

/** docs/dizayn/ekranlar.md, 2-bo'lim: chap menyu (rolga qarab), header, kontent. */
export default function MainLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const screens = Grid.useBreakpoint();
  const narrow = !screens.xl; // 1200 px dan tor
  const [collapsed, setCollapsed] = useState<boolean | null>(null);
  const isCollapsed = collapsed ?? narrow;

  const handle = useMatches().at(-1)?.handle as RouteHandle | undefined;
  const items = user ? menuFor(user.roles) : [];
  const selected = activeMenuKey(location.pathname);

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider
        width={SIDER_WIDTH}
        collapsible
        collapsed={isCollapsed}
        onCollapse={setCollapsed}
        trigger={null}
        theme="light"
        style={{ borderRight: '1px solid var(--ant-color-border-secondary)' }}
      >
        <Flex vertical style={{ height: '100%' }}>
          <Link
            to="/"
            aria-label="Dental, bosh sahifa"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              gap: 10,
              paddingInline: isCollapsed ? 0 : 20,
              height: HEADER_HEIGHT,
            }}
          >
            <Logo size={32} />
            {!isCollapsed && (
              <Typography.Text strong style={{ fontSize: 18, color: 'var(--ant-color-primary)' }}>
                Dental
              </Typography.Text>
            )}
          </Link>
          <Menu
            mode="inline"
            selectedKeys={selected ? [selected] : []}
            items={items.map((item) => ({
              key: item.key,
              icon: <item.icon />,
              label: <Link to={item.path}>{item.label}</Link>,
            }))}
            style={{ borderInlineEnd: 'none', flex: 1 }}
          />
          <div
            style={{
              padding: isCollapsed ? '12px 0' : '12px 24px',
              textAlign: isCollapsed ? 'center' : 'left',
            }}
          >
            <HealthBadge compact={isCollapsed} />
          </div>
        </Flex>
      </Layout.Sider>

      <Layout>
        <Layout.Header
          style={{
            height: HEADER_HEIGHT,
            lineHeight: `${HEADER_HEIGHT}px`,
            paddingInline: 16,
            borderBottom: '1px solid var(--ant-color-border-secondary)',
          }}
        >
          <Flex justify="space-between" align="center" style={{ height: '100%' }} gap={12}>
            <Flex align="center" gap={12} style={{ minWidth: 0 }}>
              <Button
                type="text"
                aria-label={isCollapsed ? 'Menyuni ochish' : "Menyuni yig'ish"}
                icon={isCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed(!isCollapsed)}
              />
              <Typography.Text strong ellipsis style={{ fontSize: 16 }}>
                {handle?.title}
              </Typography.Text>
            </Flex>

            <Flex align="center" gap={4} style={{ flex: 'none' }}>
              <ThemeSwitch />
              {user && (
                <Dropdown
                  trigger={['click']}
                  menu={{
                    items: [
                      { key: 'password', icon: <KeyOutlined />, label: 'Parolni almashtirish' },
                      { type: 'divider' },
                      { key: 'logout', icon: <LogoutOutlined />, label: 'Chiqish', danger: true },
                    ],
                    onClick: ({ key }) => {
                      if (key === 'password') navigate('/change-password');
                      if (key === 'logout') void logout();
                    },
                  }}
                >
                  <Button type="text" style={{ height: 'auto', paddingBlock: 4, minHeight: narrow ? 40 : undefined }}>
                    <Flex align="center" gap={8}>
                      <Typography.Text>{user.fullName}</Typography.Text>
                      {screens.md &&
                        user.roles.map((role) => (
                          <Tag key={role} style={{ marginInlineEnd: 0 }}>
                            {ROLE_MAP[role].label}
                          </Tag>
                        ))}
                      <DownOutlined style={{ fontSize: 10 }} />
                    </Flex>
                  </Button>
                </Dropdown>
              )}
            </Flex>
          </Flex>
        </Layout.Header>

        <Layout.Content style={{ padding: narrow ? 16 : 24 }}>
          {WRONG_TIMEZONE && (
            <Alert
              type="warning"
              showIcon
              title="Kompyuter vaqt zonasi Toshkent (UTC+5) ga sozlanmagan. Taqvim va hisobot vaqtlari noto'g'ri ko'rinishi mumkin."
              style={{ marginBottom: 16 }}
            />
          )}
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
