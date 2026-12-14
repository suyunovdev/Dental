import { Button, Dropdown } from 'antd';
import { DesktopOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useThemeMode, type ThemeMode } from '@/app/themeMode';

const OPTIONS = [
  { key: 'light', icon: <SunOutlined />, label: "Yorug'" },
  { key: 'dark', icon: <MoonOutlined />, label: "Qorong'i" },
  { key: 'system', icon: <DesktopOutlined />, label: 'Kompyuter sozlamasi' },
];

/** Yorug' / qorong'i rejim tanlovi. Tanlov shu brauzerda saqlanadi. */
export function ThemeSwitch() {
  const { mode, dark, setMode } = useThemeMode();
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: OPTIONS,
        selectable: true,
        selectedKeys: [mode],
        onClick: ({ key }) => setMode(key as ThemeMode),
      }}
    >
      <Button
        type="text"
        aria-label={`Ko'rinish: ${dark ? "qorong'i" : "yorug'"}. O'zgartirish`}
        icon={dark ? <MoonOutlined /> : <SunOutlined />}
      />
    </Dropdown>
  );
}
