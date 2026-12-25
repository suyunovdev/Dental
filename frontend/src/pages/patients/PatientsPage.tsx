import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  EditOutlined,
  EyeOutlined,
  FolderOutlined,
  InboxOutlined,
  MedicineBoxOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  useArchivePatient,
  usePatients,
  useUnarchivePatient,
  type Patient,
} from '../../api/patients';
import { ConfirmButton } from '../../components/ConfirmButton';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PageHeader } from '../../components/PageHeader';
import { formatPhone, getAge } from '../../lib/format';
import type { Role } from '../../lib/labels';
import { useTableParams } from '../../lib/useTableParams';
import { useTablet } from '../../lib/useTablet';
import { useTone } from '../../lib/useTone';
import { PatientFormModal } from './PatientFormModal';

const { Text } = Typography;

/** Allergiya belgisi (tokenlar.md: xato / diqqat ranglari) */
const ALLERGY = { textColor: '#B91C1C', bgColor: '#FEF2F2', borderColor: '#FCA5A5' };

export interface PatientsPageProps {
  currentUserRole: Role; // Majburiy prop (xavfsizlik va aniq rollar boshqaruvi uchun)
  onOpenPatientCard?: (patientId: number) => void;
}

/**
 * Bemorlar ro'yxati sahifasi (/patients)
 * Arxitektura va TZ (T-22) talablari:
 * 1. Qidiruv (300 ms kechikish bilan, URL'da saqlanadi)
 * 2. Jadval: №, F.I.Sh., telefon, yosh, amallar (Ochish, Tahrirlash)
 * 3. Server sahifalash va qatorni bosish -> karta
 * 4. ADMIN: arxivlash, arxivdan qaytarish va "Arxivdagilar" filtri
 * 5. Rollar cheklovi: Faqat ADMIN va RECEPTIONIST yangi bemor qo'shadi; CASHIER tahrirlay olmaydi.
 * 6. 4 holat: yuklanmoqda (Skeleton), bo'sh (EmptyState), xato (ErrorState), ma'lumot
 */
export const PatientsPage: React.FC<PatientsPageProps> = ({
  currentUserRole,
  onOpenPatientCard,
}) => {
  const { token } = theme.useToken();
  const isTablet = useTablet();
  const tone = useTone();
  const actionSize = isTablet ? 'large' : 'small';
  const controlSize = isTablet ? 'large' : 'middle';
  const { page, pageSize, search, setPage, setPageSize, setSearch } = useTableParams({
    defaultPage: 1,
    defaultPageSize: 20,
  });

  const [searchInput, setSearchInput] = useState(search);
  const [includeArchived, setIncludeArchived] = useState(false);

  // Modal holatlari
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);

  // Rollar bo'yicha ruxsatlar (api.md 4.4)
  const isAdmin = currentUserRole === 'ADMIN';
  const canCreatePatient = currentUserRole === 'ADMIN' || currentUserRole === 'RECEPTIONIST';
  const canEditPatient =
    currentUserRole === 'ADMIN' ||
    currentUserRole === 'RECEPTIONIST' ||
    currentUserRole === 'DOCTOR';

  // 300 ms debounce qidiruv
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== search) {
        setSearch(searchInput);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, search, setSearch]);

  // TanStack Query orqali bemorlarni yuklash (arxitektura.md 181-qator)
  const { data, isLoading, isError, error, refetch } = usePatients({
    search,
    page,
    pageSize,
    archived: isAdmin && includeArchived,
  });

  const patients = data?.items ?? [];
  const total = data?.total ?? 0;

  // Bo'sh sahifa tekshiruvi: 2-sahifadagi yagona bemor arxivlansa, oldingi sahifaga qaytish
  useEffect(() => {
    if (data && data.items.length === 0 && page > 1 && total > 0) {
      setPage(page - 1);
    }
  }, [data, page, total, setPage]);

  // Arxivlash va arxivdan qaytarish mutatsiyalari
  const archiveMutation = useArchivePatient();
  const unarchiveMutation = useUnarchivePatient();

  const handleArchive = async (patient: Patient) => {
    try {
      await archiveMutation.mutateAsync(patient.id);
      message.success(`${patient.fullName} arxivlandi`);
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : 'Arxivlashda xatolik yuz berdi');
    }
  };

  const handleUnarchive = async (patient: Patient) => {
    try {
      await unarchiveMutation.mutateAsync(patient.id);
      message.success(`${patient.fullName} arxivdan chiqarildi`);
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : 'Arxivdan chiqarishda xatolik yuz berdi');
    }
  };

  const handleEdit = (patient: Patient, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingPatient(patient);
    setModalOpen(true);
  };

  const handleCreate = () => {
    setEditingPatient(null);
    setModalOpen(true);
  };

  const handleRowClick = (patient: Patient) => {
    if (onOpenPatientCard) {
      onOpenPatientCard(patient.id);
    } else {
      message.info(`Bemor kartasi ochilmoqda: ${patient.fullName} (ID: ${patient.id})`);
    }
  };

  const columns: ColumnsType<Patient> = [
    {
      title: '№',
      key: 'index',
      width: 60,
      align: 'center',
      render: (_, __, index) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', color: token.colorTextSecondary }}>
          {(page - 1) * pageSize + index + 1}
        </span>
      ),
    },
    {
      title: 'F.I.Sh.',
      dataIndex: 'fullName',
      key: 'fullName',
      render: (fullName: string, record: Patient) => (
        <Space direction="vertical" size={2}>
          <Space>
            <Text strong style={{ color: token.colorText }}>
              {fullName}
            </Text>
            {record.isArchived && (
              <Tag color="default" style={{ borderRadius: 4 }}>
                Arxivlangan
              </Tag>
            )}
          </Space>
          {record.allergies && (
            <Tooltip title={`Allergiya: ${record.allergies}`}>
              <Tag
                style={{
                  ...tone.status(ALLERGY),
                  borderRadius: 4,
                  fontSize: 11,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <MedicineBoxOutlined />
                {record.allergies.length > 35
                  ? `${record.allergies.slice(0, 35)}...`
                  : record.allergies}
              </Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: 'Telefon',
      dataIndex: 'phone',
      key: 'phone',
      width: 170,
      render: (phone: string, record: Patient) => (
        <Space direction="vertical" size={0}>
          <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>
            {formatPhone(phone)}
          </span>
          {record.phone2 && (
            <Text type="secondary" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
              {formatPhone(record.phone2)}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Yosh',
      key: 'age',
      width: 100,
      render: (_, record: Patient) => {
        const age = getAge(record.birthDate);
        return (
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            {age !== null ? `${age} yosh` : '—'}
          </span>
        );
      },
    },
    {
      title: 'Manzil',
      dataIndex: 'address',
      key: 'address',
      responsive: ['xl'], // 1024 px da yashiriladi (T-53 #95)
      ellipsis: true,
      render: (address: string | null) => (
        <Text type="secondary" ellipsis>
          {address || '—'}
        </Text>
      ),
    },
    {
      title: 'Amallar',
      key: 'actions',
      width: isTablet ? 160 : 220,
      align: 'right',
      render: (_, record: Patient) => (
        <Space size={isTablet ? 0 : 4} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Bemor kartasini ochish">
            <Button
              size={actionSize}
              type="link"
              icon={<EyeOutlined />}
              aria-label="Ochish"
              onClick={() => handleRowClick(record)}
            >
              {isTablet ? null : 'Ochish'}
            </Button>
          </Tooltip>

          {canEditPatient && (
            <Tooltip title="Tahrirlash">
              <Button
                size={actionSize}
                type="text"
                icon={<EditOutlined />}
                aria-label="Tahrirlash"
                onClick={(e) => handleEdit(record, e)}
              >
                {isTablet ? null : 'Tahrirlash'}
              </Button>
            </Tooltip>
          )}

          {isAdmin &&
            (record.isArchived ? (
              <Tooltip title="Arxivdan chiqarish">
                <span>
                  <ConfirmButton
                    title="Bemor arxivdan chiqarilsinmi?"
                    description={`${record.fullName} faol bemorlar ro'yxatiga qaytariladi.`}
                    okText="Arxivdan chiqarish"
                    danger={false}
                    size={actionSize}
                    type="text"
                    icon={<FolderOutlined />}
                    aria-label="Arxivdan chiqarish"
                    onConfirm={() => handleUnarchive(record)}
                  >
                    {isTablet ? null : 'Tiklash'}
                  </ConfirmButton>
                </span>
              </Tooltip>
            ) : (
              <Tooltip title="Arxivlash">
                <span>
                  <ConfirmButton
                    title="Bemor arxivlansinmi?"
                    description={`${record.fullName} asosiy qidiruvdan yashiriladi.`}
                    okText="Arxivlash"
                    danger
                    size={actionSize}
                    type="text"
                    icon={<InboxOutlined />}
                    aria-label="Arxivlash"
                    onConfirm={() => handleArchive(record)}
                  >
                    {isTablet ? null : 'Arxiv'}
                  </ConfirmButton>
                </span>
              </Tooltip>
            ))}
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: isTablet ? '12px' : '24px', maxWidth: 1400, margin: '0 auto' }}>
      {/* Sarlavha va asosiy amal */}
      <PageHeader
        title="Bemorlar"
        description="Klinika bemorlari ro'yxati, qidiruv va kartani boshqarish"
        breadcrumbs={[{ title: 'Asosiy', href: '/' }, { title: 'Bemorlar' }]}
        extra={
          canCreatePatient ? (
            <Button
              size={controlSize}
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleCreate}
            >
              Yangi bemor
            </Button>
          ) : null
        }
      />

      {/* Filtrlar paneli */}
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <div style={{ flex: '1 1 320px', maxWidth: 480 }}>
            <Input
              size={controlSize}
              prefix={<SearchOutlined style={{ color: 'var(--ant-color-text-tertiary)' }} />}
              placeholder="Bemor F.I.Sh. yoki telefon raqami bo'yicha qidirish..."
              allowClear
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Space size={16} wrap>
            {isAdmin && (
              <Checkbox
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              >
                Arxivdagilarni ham ko'rsatish
              </Checkbox>
            )}

            <Button
              size={controlSize}
              icon={<ReloadOutlined />}
              onClick={() => refetch()}
              loading={isLoading}
            >
              Yangilash
            </Button>
          </Space>
        </div>
      </Card>

      {/* 4 holat: Xatolik, Yuklanmoqda, Bo'sh, Ma'lumot */}
      {isError ? (
        <Card style={{ borderRadius: 8 }}>
          <ErrorState
            title="Bemorlar ro'yxatini yuklab bo'lmadi"
            message={
              error instanceof Error
                ? error.message
                : "Bemorlar ro'yxatini yuklashda kutilmagan xatolik yuz berdi"
            }
            onRetry={() => refetch()}
          />
        </Card>
      ) : isLoading && patients.length === 0 ? (
        <Card style={{ borderRadius: 8, padding: 24 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      ) : patients.length === 0 ? (
        <Card style={{ borderRadius: 8 }}>
          <EmptyState
            title="Bemor topilmadi"
            description={
              search
                ? `"${search}" so'rovi bo'yicha hech qanday bemor ma'lumoti topilmadi.`
                : "Hozircha klinikada ro'yxatdan o'tgan bemorlar mavjud emas."
            }
            action={
              canCreatePatient ? (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                  Yangi bemor qo'shish
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 8, overflow: 'hidden' }}>
          <Table<Patient>
            rowKey="id"
            columns={columns}
            dataSource={patients}
            loading={isLoading}
            scroll={{ x: 'max-content' }}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: ['10', '20', '50', '100'],
              showTotal: (totalCount) => `Jami: ${totalCount} nafar bemor`,
              onChange: (p, ps) => {
                setPage(p);
                if (ps !== pageSize) setPageSize(ps);
              },
            }}
            onRow={(record) => ({
              onClick: () => handleRowClick(record),
              style: { cursor: 'pointer' },
            })}
          />
        </Card>
      )}

      {/* Bemor yaratish va tahrirlash modali */}
      <PatientFormModal
        open={modalOpen}
        initialData={editingPatient}
        currentUserRole={currentUserRole}
        onClose={() => {
          setModalOpen(false);
          setEditingPatient(null);
        }}
        onSuccess={() => {
          refetch();
        }}
        onOpenCard={(patientId) => {
          if (onOpenPatientCard) {
            onOpenPatientCard(patientId);
          } else {
            message.info(`Bemor kartasi ochilmoqda (ID: ${patientId})`);
          }
        }}
      />
    </div>
  );
};
