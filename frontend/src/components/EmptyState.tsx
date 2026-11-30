import React from 'react';
import { Empty, Typography, theme } from 'antd';

const { Text } = Typography;

export interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  image?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Bo'sh holat komponenti (ro'yxat yoki ma'lumot bo'lmaganda)
 * Har sahifada 4 holatdan (bo'sh holat) biri sifatida ishlatiladi.
 * Ranglar va shriftlar AntD theme.useToken() orqali olinadi.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title = "Ma'lumot topilmadi",
  description,
  action,
  image = Empty.PRESENTED_IMAGE_SIMPLE,
  className,
  style,
}) => {
  const { token } = theme.useToken();

  return (
    <div
      className={className}
      style={{
        padding: '32px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
    >
      <Empty
        image={image}
        description={
          <div>
            <div style={{ fontWeight: 500, fontSize: 15, color: token.colorText }}>
              {title}
            </div>
            {description && (
              <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
                {description}
              </Text>
            )}
          </div>
        }
      >
        {action}
      </Empty>
    </div>
  );
};
