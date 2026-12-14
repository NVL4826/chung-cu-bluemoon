import type { ReactNode } from 'react';
import { Button, Flex, Space, Typography } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useLocale } from '../i18n/LocaleContext';

/**
 * Khung tiêu đề trang dùng chung cho các đợt UX-2…UX-6 (UX-0):
 * nút quay lại (tuỳ chọn) → tiêu đề mức 1 + mô tả → vùng hành động chính bên phải.
 * Giữ nguyên thang typography/spacing hiện tại (Title level 1, nhịp 16px), không token mới.
 */
interface Props {
  title: ReactNode;
  description?: ReactNode;
  extra?: ReactNode;
  onBack?: () => void;
}

export default function PageHeader({ title, description, extra, onBack }: Props) {
  const { t } = useLocale();
  return (
    <div style={{ marginBottom: 16 }}>
      {onBack && (
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={onBack}
          style={{ paddingInline: 0, marginBottom: 8 }}
        >
          {t.common.back}
        </Button>
      )}
      <Flex justify="space-between" align="flex-start" gap="large" wrap>
        <div style={{ minWidth: 0 }}>
          <Typography.Title level={1} style={{ marginTop: 0, marginBottom: description ? 4 : 0 }}>
            {title}
          </Typography.Title>
          {description && <Typography.Text type="secondary">{description}</Typography.Text>}
        </div>
        {extra && <Space wrap>{extra}</Space>}
      </Flex>
    </div>
  );
}
