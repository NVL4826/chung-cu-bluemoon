import type { ReactNode } from 'react';
import { Button, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useLocale } from '../i18n/LocaleContext';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[];
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  extraActions?: (row: T) => ReactNode;
}

export default function ResourceTable<T extends object>({
  columns, rows, onEdit, onDelete, extraActions,
}: Props<T>) {
  const { t } = useLocale();
  const hasActions = Boolean(onEdit || onDelete || extraActions);
  const antdColumns: ColumnsType<T> = columns.map((column) => ({
    title: column.label,
    key: column.key,
    render: (_: unknown, row: T) =>
      column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? ''),
  }));
  if (hasActions) {
    antdColumns.push({
      title: t.common.actions,
      key: 'actions',
      fixed: 'right',
      render: (_: unknown, row: T) => (
        <Space size="small">
          {extraActions?.(row)}
          {onEdit && (
            <Button size="small" onClick={() => onEdit(row)}>{t.common.edit}</Button>
          )}
          {onDelete && (
            <Button size="small" danger onClick={() => onDelete(row)}>{t.common.delete}</Button>
          )}
        </Space>
      ),
    });
  }
  // AntD 6 không khuyến khích rowKey theo index — gắn khoá ổn định vào bản sao dòng.
  const keyedRows = rows.map((row, index) => ({ ...(row as object), __rk: index }));
  return (
    <Table<T>
      columns={antdColumns}
      dataSource={keyedRows as T[]}
      rowKey="__rk"
      pagination={false}
      scroll={{ x: 'max-content' }}
      size="small"
      locale={{ emptyText: <Typography.Text type="secondary">{t.common.noRecords}</Typography.Text> }}
    />
  );
}
