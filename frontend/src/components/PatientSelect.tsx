import React, { useEffect, useMemo, useState } from 'react';
import { Button, Divider, Select, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { formatPhone } from '../lib/format';

const { Text } = Typography;

export interface PatientOption {
  id: number;
  fullName: string;
  phone: string;
  birthYear?: number | string | null;
}

export interface PatientSelectProps {
  value?: number | null;
  onChange?: (patientId: number | null, patient?: PatientOption) => void;
  onCreateNew?: () => void;
  placeholder?: string;
  disabled?: boolean;
  status?: '' | 'warning' | 'error';
  style?: React.CSSProperties;
  className?: string;
  options?: PatientOption[]; // Tashqi variantlar (agar berilsa)
}

// T-22 API tayyor bo'lguncha ishlatiladigan soxta (mock) ma'lumotlar
const DEFAULT_MOCK_PATIENTS: PatientOption[] = [
  { id: 1, fullName: 'Karimova Dilnoza', phone: '+998901234567', birthYear: 1990 },
  { id: 2, fullName: 'Aliyev Jasur Anvarovich', phone: '+998931112233', birthYear: 1985 },
  { id: 3, fullName: 'Karimov Sardor', phone: '+998901234567', birthYear: 2012 }, // Oila a'zosi
  { id: 4, fullName: 'Usmonova Malika', phone: '+998977778899', birthYear: 1998 },
];

/**
 * Bemorni qidiruvli tanlash komponenti
 * 300 ms kechikish (debounce) bilan qidiradi.
 * arxitektura.md 7.6 bo'yicha: telefon bo'yicha qidiruv kamida 3 ta raqam bo'lgandagina ishlaydi.
 * Variantlar "FIO · Telefon · Tug'ilgan yil" ko'rinishida chiqadi.
 * Pastida "+ Yangi bemor" tugmasi mavjud.
 */
export const PatientSelect: React.FC<PatientSelectProps> = ({
  value,
  onChange,
  onCreateNew,
  placeholder = 'Bemor ismi yoki telefon raqami...',
  disabled,
  status,
  style,
  className,
  options = DEFAULT_MOCK_PATIENTS,
}) => {
  const [searchValue, setSearchValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // 300 ms debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchValue);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchValue]);

  // Filtrlangan bemorlar ro'yxati (ism yoki telefon bo'yicha)
  const filteredOptions = useMemo(() => {
    if (!debouncedSearch.trim()) return options;
    const q = debouncedSearch.toLowerCase().trim();
    const qd = q.replace(/\D/g, '');

    return options.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        (qd.length >= 3 && p.phone.replace(/\D/g, '').includes(qd))
    );
  }, [options, debouncedSearch]);

  const selectOptions = useMemo(() => {
    return filteredOptions.map((p) => ({
      value: p.id,
      label: `${p.fullName} · ${formatPhone(p.phone)} · ${p.birthYear ?? '—'}`,
      patient: p,
    }));
  }, [filteredOptions]);

  const handleChange = (selectedId: number | null) => {
    if (onChange) {
      const selected = options.find((p) => p.id === selectedId);
      onChange(selectedId, selected);
    }
  };

  const renderDropdown = (menu: React.ReactNode) => (
    <div>
      {menu}
      {onCreateNew && (
        <>
          <Divider style={{ margin: '4px 0' }} />
          <div style={{ padding: '4px 8px' }}>
            <Button
              type="link"
              icon={<PlusOutlined />}
              onClick={onCreateNew}
              style={{ width: '100%', textAlign: 'left', padding: '4px 8px' }}
            >
              Yangi bemor qo'shish
            </Button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <Select
      showSearch
      allowClear
      value={value}
      onChange={handleChange}
      onSearch={(val) => setSearchValue(val)}
      filterOption={false}
      placeholder={placeholder}
      disabled={disabled}
      status={status}
      className={className}
      style={{ width: '100%', ...style }}
      options={selectOptions}
      notFoundContent={
        <div style={{ padding: '8px 12px', textAlign: 'center' }}>
          <Text type="secondary">Bemor topilmadi</Text>
        </div>
      }
      popupRender={renderDropdown}
    />
  );
};
