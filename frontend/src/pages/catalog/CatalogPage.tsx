import { useState } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  Flex,
  Input,
  List,
  Popconfirm,
  Row,
  Skeleton,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router';
import {
  useCategories,
  useServices,
  useUpdateService,
  type ServiceCategory,
  type ServiceItem,
} from '@/api/catalog';
import { getErrorMessage } from '@/api/client';
import { useAuth } from '@/auth/useAuth';
import { EmptyState, ErrorState, MoneyText, PageHeader } from '@/components';
import { useTablet } from '@/lib/useTablet';
import CategoryModal from './CategoryModal';
import ServiceModal from './ServiceModal';

const ALL = 'all';

/** /catalog (T-23): chapda toifalar, o'ngda xizmatlar. Tahrir faqat ADMIN. */
export default function CatalogPage() {
  const { user } = useAuth();
  const isAdmin = user?.roles.includes('ADMIN') ?? false;
  const isTablet = useTablet();
  const actionSize = isTablet ? 'large' : 'small';
  const controlSize = isTablet ? 'large' : 'middle';
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const selected = params.get('category') ?? ALL;
  const categoryId = selected === ALL ? undefined : Number(selected);
  const search = params.get('search') ?? '';
  const [searchInput, setSearchInput] = useState(search);
  const [showInactive, setShowInactive] = useState(false);
  const includeInactive = isAdmin && showInactive;

  const categories = useCategories();
  const services = useServices({ categoryId, search: search || undefined, includeInactive });
  const updateService = useUpdateService();

  const [categoryModal, setCategoryModal] = useState<{
    open: boolean;
    category: ServiceCategory | null;
  }>({
    open: false,
    category: null,
  });
  const [serviceModal, setServiceModal] = useState<{ open: boolean; service: ServiceItem | null }>({
    open: false,
    service: null,
  });

  const setParam = (key: string, value?: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const visibleCategories = (categories.data ?? []).filter((c) => includeInactive || c.isActive);

  const toggleService = async (s: ServiceItem) => {
    try {
      await updateService.mutateAsync({ id: s.id, dto: { isActive: !s.isActive } });
      message.success(s.isActive ? 'Xizmat nofaol qilindi' : 'Xizmat faollashtirildi');
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const columns: ColumnsType<ServiceItem> = [
    { title: 'Kod', dataIndex: 'code', width: 90, render: (code: string | null) => code ?? '—' },
    { title: 'Xizmat nomi', dataIndex: 'name' },
    ...(categoryId === undefined
      ? [{ title: 'Toifa', dataIndex: 'categoryName', responsive: ['lg' as const] }]
      : []),
    {
      title: 'Narx',
      dataIndex: 'price',
      align: 'right',
      onCell: () => ({ style: { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } }),
      render: (price: number) => <MoneyText amount={price} />,
    },
    {
      title: 'Taxminiy vaqt',
      dataIndex: 'durationMin',
      align: 'right',
      onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
      render: (m: number) => `${m} daq`,
    },
    ...(includeInactive
      ? [
          {
            title: 'Holat',
            dataIndex: 'isActive',
            render: (active: boolean) =>
              active ? <Tag color="success">Faol</Tag> : <Tag>Nofaol</Tag>,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            title: 'Amallar',
            key: 'actions',
            align: 'right' as const,
            render: (_: unknown, s: ServiceItem) => (
              <Space size={0}>
                <Button
                  size={actionSize}
                  type="link"
                  onClick={() => setServiceModal({ open: true, service: s })}
                >
                  Tahrirlash
                </Button>
                <Popconfirm
                  title={s.isActive ? 'Xizmat nofaol qilinsinmi?' : 'Xizmat faollashtirilsinmi?'}
                  description={s.isActive ? "Yangi tashriflarda tanlab bo'lmaydi" : undefined}
                  okText="Ha"
                  cancelText="Yo'q"
                  onConfirm={() => toggleService(s)}
                >
                  <Button size={actionSize} type="link" danger={s.isActive}>
                    {s.isActive ? 'Nofaol qilish' : 'Faollashtirish'}
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]
      : []),
  ];

  const selectedName =
    categoryId === undefined
      ? 'Barcha xizmatlar'
      : (categories.data?.find((c) => c.id === categoryId)?.name ?? 'Xizmatlar');

  return (
    <>
      <PageHeader
        title="Xizmatlar va narxlar"
        description={isAdmin ? 'Preyskurantni boshqarish' : 'Klinika preyskuranti'}
        extra={
          isAdmin && (
            <Button
              size={controlSize}
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setServiceModal({ open: true, service: null })}
            >
              Xizmat qo'shish
            </Button>
          )
        }
      />

      <Row gutter={[16, 16]}>
        <Col xs={24} md={8} xl={6}>
          <Card
            title="Toifalar"
            size="small"
            extra={
              isAdmin && (
                <Button
                  size={actionSize}
                  icon={<PlusOutlined />}
                  onClick={() => setCategoryModal({ open: true, category: null })}
                >
                  Toifa
                </Button>
              )
            }
          >
            {categories.isPending ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : categories.isError ? (
              <ErrorState
                message={getErrorMessage(categories.error)}
                onRetry={() => categories.refetch()}
              />
            ) : (
              <List<{ key: string; category: ServiceCategory | null }>
                dataSource={[
                  { key: ALL, category: null },
                  ...visibleCategories.map((c) => ({ key: String(c.id), category: c })),
                ]}
                renderItem={({ key, category }) => {
                  const active = key === selected;
                  return (
                    <List.Item
                      onClick={() => setParam('category', key === ALL ? undefined : key)}
                      style={{
                        cursor: 'pointer',
                        paddingInline: 12,
                        borderRadius: 6,
                        background: active ? 'var(--ant-color-primary-bg)' : undefined,
                      }}
                      actions={
                        isAdmin && category
                          ? [
                              <Button
                                key="edit"
                                type="text"
                                size={actionSize}
                                aria-label="Toifani tahrirlash"
                                icon={<EditOutlined />}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCategoryModal({ open: true, category });
                                }}
                              />,
                            ]
                          : undefined
                      }
                    >
                      <Typography.Text
                        strong={active}
                        type={category && !category.isActive ? 'secondary' : undefined}
                        style={active ? { color: 'var(--ant-color-primary)' } : undefined}
                      >
                        {category?.name ?? 'Barcha xizmatlar'}
                        {category && !category.isActive && ' (nofaol)'}
                      </Typography.Text>
                    </List.Item>
                  );
                }}
              />
            )}
          </Card>
        </Col>

        <Col xs={24} md={16} xl={18}>
          <Card
            title={selectedName}
            size="small"
            extra={
              <Flex gap={12} align="center" wrap>
                {isAdmin && (
                  <Space size={6}>
                    <Switch size="small" checked={showInactive} onChange={setShowInactive} />
                    <Typography.Text type="secondary">Nofaollarni ko'rsatish</Typography.Text>
                  </Space>
                )}
                <Input.Search
                  allowClear
                  size={isTablet ? 'large' : 'small'}
                  placeholder="Nomi yoki kodi"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onSearch={(v) => setParam('search', v.trim() || undefined)}
                  style={{ width: isTablet ? '100%' : 220, minWidth: 180 }}
                />
              </Flex>
            }
          >
            {services.isError ? (
              <ErrorState
                message={getErrorMessage(services.error)}
                onRetry={() => services.refetch()}
              />
            ) : (
              <Table<ServiceItem>
                rowKey="id"
                size="middle"
                columns={columns}
                dataSource={services.data}
                loading={services.isPending || services.isFetching}
                pagination={false}
                scroll={{ x: 'max-content' }}
                locale={{
                  emptyText: services.isPending ? (
                    ' '
                  ) : (
                    <EmptyState
                      title={search ? 'Hech narsa topilmadi' : "Bu toifada xizmatlar yo'q"}
                      action={
                        isAdmin && !search ? (
                          <Button
                            icon={<PlusOutlined />}
                            onClick={() => setServiceModal({ open: true, service: null })}
                          >
                            Xizmat qo'shish
                          </Button>
                        ) : undefined
                      }
                    />
                  ),
                }}
              />
            )}
          </Card>
        </Col>
      </Row>

      {isAdmin && (
        <>
          <CategoryModal
            open={categoryModal.open}
            category={categoryModal.category}
            onClose={() => setCategoryModal({ open: false, category: null })}
          />
          <ServiceModal
            open={serviceModal.open}
            service={serviceModal.service}
            categories={categories.data ?? []}
            defaultCategoryId={categoryId}
            onClose={() => setServiceModal({ open: false, service: null })}
          />
        </>
      )}
    </>
  );
}
