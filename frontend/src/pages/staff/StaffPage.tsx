import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Flex,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router';
import type { Role } from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import {
  generateTempPassword,
  useBlockUser,
  useResetPassword,
  useUnblockUser,
  useUsers,
  type User,
} from '@/api/users';
import { useAuth } from '@/auth/useAuth';
import { EmptyState, ErrorState, PageHeader } from '@/components';
import { formatPhone } from '@/lib/format';
import { ROLE_MAP } from '@/lib/labels';
import ScheduleDrawer from './ScheduleDrawer';
import StaffDrawer from './StaffDrawer';
import TempPasswordModal from './TempPasswordModal';

const PAGE_SIZE = 20;
const ROLES = Object.keys(ROLE_MAP) as Role[];

export default function StaffPage() {
  const { user: me } = useAuth();
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const search = params.get('search') ?? '';
  const role = (params.get('role') as Role | null) ?? undefined;
  const status = params.get('status') ?? undefined;
  const [searchInput, setSearchInput] = useState(search);

  const users = useUsers({
    search: search || undefined,
    role,
    isActive: status === undefined ? undefined : status === 'active',
    page,
    pageSize: PAGE_SIZE,
  });
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const resetPassword = useResetPassword();

  const [drawer, setDrawer] = useState<{ open: boolean; user: User | null }>({
    open: false,
    user: null,
  });
  const [scheduleFor, setScheduleFor] = useState<User | null>(null);
  const [tempPassword, setTempPassword] = useState<{ password: string; fullName: string } | null>(
    null,
  );

  const setParam = (key: string, value: string | undefined) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const toggleActive = async (u: User) => {
    try {
      if (u.isActive) await block.mutateAsync(u.id);
      else await unblock.mutateAsync(u.id);
      message.success(u.isActive ? 'Xodim bloklandi' : 'Xodim faollashtirildi');
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const doResetPassword = async (u: User) => {
    const password = generateTempPassword();
    try {
      await resetPassword.mutateAsync({ id: u.id, newPassword: password });
      setTempPassword({ password, fullName: u.fullName });
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const columns: ColumnsType<User> = [
    {
      title: 'F.I.Sh.',
      dataIndex: 'fullName',
      render: (name: string, u) => (
        <Space>
          {u.roles.includes('DOCTOR') && u.color && (
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: u.color,
                display: 'inline-block',
              }}
            />
          )}
          <Typography.Text strong>{name}</Typography.Text>
        </Space>
      ),
    },
    { title: 'Login', dataIndex: 'username' },
    {
      title: 'Telefon',
      dataIndex: 'phone',
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      render: (phone: string | null) => (phone ? formatPhone(phone) : '—'),
    },
    {
      title: 'Rollar',
      dataIndex: 'roles',
      render: (roles: Role[]) => (
        <Flex gap={4} wrap>
          {roles.map((r) => (
            <Tag
              key={r}
              color={ROLE_MAP[r].bgColor}
              style={{ color: ROLE_MAP[r].textColor, borderColor: ROLE_MAP[r].borderColor }}
            >
              {ROLE_MAP[r].label}
            </Tag>
          ))}
        </Flex>
      ),
    },
    {
      title: 'Mutaxassislik / ulush',
      render: (_, u) =>
        u.roles.includes('DOCTOR')
          ? `${u.specialty ?? '—'}${u.sharePercent != null ? ` · ${u.sharePercent}%` : ''}`
          : '—',
    },
    {
      title: 'Holat',
      dataIndex: 'isActive',
      render: (active: boolean) =>
        active ? <Tag color="success">Faol</Tag> : <Tag color="default">Bloklangan</Tag>,
    },
    {
      title: 'Amallar',
      key: 'actions',
      align: 'right',
      render: (_, u) => (
        <Space size={0} wrap>
          <Button type="link" onClick={() => setDrawer({ open: true, user: u })}>
            Tahrirlash
          </Button>
          {u.roles.includes('DOCTOR') && (
            <Button type="link" onClick={() => setScheduleFor(u)}>
              Ish jadvali
            </Button>
          )}
          <Popconfirm
            title="Parol tiklansinmi?"
            description="Yangi vaqtinchalik parol yaratiladi, eski parol ishlamaydi"
            okText="Ha, tiklash"
            cancelText="Yo'q"
            onConfirm={() => doResetPassword(u)}
          >
            <Button type="link">Parolni tiklash</Button>
          </Popconfirm>
          <Popconfirm
            title={u.isActive ? 'Xodim bloklansinmi?' : 'Xodim faollashtirilsinmi?'}
            description={
              u.isActive ? 'Hamma sessiyalari yopiladi, tizimga kira olmaydi' : undefined
            }
            okText={u.isActive ? 'Ha, bloklash' : 'Ha, faollashtirish'}
            okButtonProps={{ danger: u.isActive }}
            cancelText="Yo'q"
            onConfirm={() => toggleActive(u)}
            disabled={u.id === me?.id}
          >
            <Button type="link" danger={u.isActive} disabled={u.id === me?.id}>
              {u.isActive ? 'Bloklash' : 'Faollashtirish'}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const hasFilters = Boolean(search || role || status);

  return (
    <>
      <PageHeader
        title="Xodimlar"
        description="Xodim qo'shish, rol berish, bloklash va parolni tiklash"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setDrawer({ open: true, user: null })}
          >
            Yangi xodim
          </Button>
        }
      />

      <Card>
        <Flex gap={12} wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder="F.I.Sh., login yoki telefon"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onSearch={(v) => setParam('search', v.trim() || undefined)}
            style={{ maxWidth: 320 }}
          />
          <Select
            allowClear
            placeholder="Rol"
            value={role}
            onChange={(v?: Role) => setParam('role', v)}
            options={ROLES.map((r) => ({ value: r, label: ROLE_MAP[r].label }))}
            style={{ width: 220 }}
          />
          <Select
            allowClear
            placeholder="Holat"
            value={status}
            onChange={(v?: string) => setParam('status', v)}
            options={[
              { value: 'active', label: 'Faol' },
              { value: 'blocked', label: 'Bloklangan' },
            ]}
            style={{ width: 160 }}
          />
        </Flex>

        {users.isError ? (
          <ErrorState message={getErrorMessage(users.error)} onRetry={() => users.refetch()} />
        ) : (
          <Table<User>
            rowKey="id"
            columns={columns}
            dataSource={users.data?.items}
            loading={users.isPending || users.isFetching}
            scroll={{ x: 960 }}
            locale={{
              emptyText: users.isPending ? (
                ' '
              ) : (
                <EmptyState
                  title="Xodimlar topilmadi"
                  description={hasFilters ? "Filtrni o'zgartirib ko'ring" : undefined}
                />
              ),
            }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total: users.data?.total ?? 0,
              showSizeChanger: false,
              showTotal: (total) => `Jami: ${total}`,
              onChange: (p) => setParam('page', p > 1 ? String(p) : undefined),
            }}
          />
        )}
      </Card>

      <StaffDrawer
        open={drawer.open}
        user={drawer.user}
        onClose={() => setDrawer({ open: false, user: null })}
        onCreated={(u, password) => {
          setDrawer({ open: false, user: null });
          message.success("Xodim qo'shildi");
          setTempPassword({ password, fullName: u.fullName });
        }}
      />
      <ScheduleDrawer doctor={scheduleFor} onClose={() => setScheduleFor(null)} />
      <TempPasswordModal
        password={tempPassword?.password ?? null}
        fullName={tempPassword?.fullName}
        onClose={() => setTempPassword(null)}
      />
    </>
  );
}
