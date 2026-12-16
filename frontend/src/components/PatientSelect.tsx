import React, { useEffect, useMemo, useState } from 'react';
import { Button, Divider, Select, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getPatient, getPatients } from '../api/patients';
import { formatPhone } from '../lib/format';

const { Text } = Typography;

export interface PatientOption {
  id: number;
  fullName: string;
  phone: string;
  birthYear?: number | string | null;
}

export interface PatientSelectProps {
  /** Form.Item beradi: label maydonga bog'lansin */
  id?: string;
  value?: number | null;
  onChange?: (patientId: number | null, patient?: PatientOption) => void;
  onCreateNew?: () => void;
  placeholder?: string;
  disabled?: boolean;
  status?: '' | 'warning' | 'error';
  style?: React.CSSProperties;
  className?: string;
  /** Tashqi variantlar. Berilmasa — backend'dan qidiriladi (GET /api/patients?search=) */
  options?: PatientOption[];
}

/**
 * Bemorni qidiruvli tanlash komponenti
 * 300 ms kechikish (debounce) bilan qidiradi.
 * arxitektura.md 7.6 bo'yicha: telefon bo'yicha qidiruv kamida 3 ta raqam bo'lgandagina ishlaydi.
 * Variantlar "F.I.Sh. · Telefon · Tug'ilgan yil" ko'rinishida chiqadi.
 * Pastida "+ Yangi bemor" tugmasi mavjud.
 */
export const PatientSelect: React.FC<PatientSelectProps> = ({
  id,
  value,
  onChange,
  onCreateNew,
  placeholder = 'Bemor ismi yoki telefon raqami...',
  disabled,
  status,
  style,
  className,
  options: externalOptions,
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
  // Backend qidiruvi (tashqi variantlar berilmagan bo'lsa)
  const remote = useQuery({
    queryKey: ['patients', 'select', debouncedSearch.trim()],
    queryFn: () =>
      getPatients({ search: debouncedSearch.trim() || undefined, page: 1, pageSize: 20 }),
    enabled: !externalOptions,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  // Tanlangan bemor ro'yxat o'zgarsa ham nomi bilan ko'rinib tursin
  const [selectedOption, setSelectedOption] = useState<PatientOption | null>(null);
  // Oldindan berilgan qiymat (masalan, bemor kartasidan "Qabulga yozish") — nomi uchun bemorni o'zi olinadi
  const presetId = !externalOptions && value && value !== selectedOption?.id ? value : 0;
  const preset = useQuery({
    queryKey: ['patients', presetId],
    queryFn: () => getPatient(presetId),
    enabled: presetId > 0,
    staleTime: 60_000,
  });

  const options = useMemo<PatientOption[]>(() => {
    if (externalOptions) return externalOptions;
    const items: PatientOption[] = (remote.data?.items ?? []).map((p) => ({
      id: p.id,
      fullName: p.fullName,
      phone: p.phone,
      birthYear: p.birthDate ? p.birthDate.slice(0, 4) : null,
    }));
    if (selectedOption && !items.some((p) => p.id === selectedOption.id))
      items.unshift(selectedOption);
    if (preset.data && !items.some((p) => p.id === preset.data.id))
      items.unshift({
        id: preset.data.id,
        fullName: preset.data.fullName,
        phone: preset.data.phone,
        birthYear: preset.data.birthDate ? preset.data.birthDate.slice(0, 4) : null,
      });
    return items;
  }, [externalOptions, remote.data, selectedOption, preset.data]);

  const filteredOptions = useMemo(() => {
    if (!externalOptions || !debouncedSearch.trim()) return options;
    const q = debouncedSearch.toLowerCase().trim();
    const qd = q.replace(/\D/g, '');

    return options.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        (qd.length >= 3 && p.phone.replace(/\D/g, '').includes(qd)),
    );
  }, [externalOptions, options, debouncedSearch]);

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
      setSelectedOption(selected ?? null);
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
      id={id}
      showSearch
      allowClear
      value={value}
      onChange={handleChange}
      onSearch={(val) => setSearchValue(val)}
      filterOption={false}
      loading={!externalOptions && remote.isFetching}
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
