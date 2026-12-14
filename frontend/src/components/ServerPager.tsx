import { Button, Flex, Select, Typography } from 'antd';
import { useLocale } from '../i18n/LocaleContext';

/**
 * Phân trang phía server cho danh sách/bảng chi tiết: chọn 5/10/20 dòng mỗi trang,
 * hiển thị trang hiện tại/tổng số trang và tổng số bản ghi (UC001/002/005/006/010/011).
 */
interface Props {
  page: number; // 0-based
  pageSize: number;
  total: number;
  onChange: (page: number, pageSize: number) => void;
}

export default function ServerPager({ page, pageSize, total, onChange }: Props) {
  const { t } = useLocale();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <Flex gap={10} align="center" wrap="wrap" style={{ marginTop: 12 }}>
      <Button disabled={page <= 0} onClick={() => onChange(page - 1, pageSize)} htmlType="button" size="small">
        {t.common.previous}
      </Button>
      <Typography.Text>
        {t.pages.common?.pageOfServer
          ? t.pages.common.pageOfServer.replace('{page}', String(page + 1)).replace('{totalPages}', String(totalPages)).replace('{total}', String(total))
          : `Page ${page + 1}/${totalPages} · ${total}`}
      </Typography.Text>
      <Button disabled={page + 1 >= totalPages} onClick={() => onChange(page + 1, pageSize)} htmlType="button" size="small">
        {t.common.next}
      </Button>
      <Select
        aria-label={t.pages.common?.pageSize ?? 'Page size'}
        value={pageSize}
        options={[5, 10, 20].map((s) => ({ value: s, label: String(s) }))}
        onChange={(value) => onChange(0, value)}
        size="small"
        style={{ width: 72 }}
      />
      <Typography.Text type="secondary">{t.pages.common?.pageSize ?? 'Page size'}</Typography.Text>
    </Flex>
  );
}
