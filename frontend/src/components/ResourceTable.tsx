import { useEffect, useState, type ReactNode } from 'react';
import { Button, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useLocale } from '../i18n/LocaleContext';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  /** DC-35: cột sắp xếp được — sắp trong dữ liệu đã tải (client) hoặc qua onSortChange (server). */
  sortable?: boolean;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[];
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  extraActions?: (row: T) => ReactNode;
  /**
   * Mặc định bật phân trang AntD trong bảng (10/trang, 10/20/50).
   * Đặt `pagination={false}` cho bảng đã phân trang phía server (pager riêng
   * như Apartment/Household/Resident/History) hoặc bảng chi tiết dạng lát cắt.
   */
  pagination?: false;
  /** DC-31: câu báo rỗng theo ngữ cảnh (chưa có dữ liệu / chưa khớp lọc…) thay câu dùng chung. */
  emptyText?: string;
  /** DC-35: sắp xếp phía server — trang cha giữ trạng thái và tải lại với tham số sort. */
  sortField?: string | null;
  sortOrder?: 'asc' | 'desc' | null;
  onSortChange?: (field: string | null, order: 'asc' | 'desc' | null) => void;
}

function compareRaw(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
}

export default function ResourceTable<T extends object>({
  columns, rows, onEdit, onDelete, extraActions, pagination, emptyText,
  sortField, sortOrder, onSortChange,
}: Props<T>) {
  const { t } = useLocale();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [clientSort, setClientSort] = useState<{ field: string; order: 'ascend' | 'descend' } | null>(null);
  // Dữ liệu đổi (lọc/tải lại) thì về trang đầu, tránh kẹt ở trang không còn dòng.
  useEffect(() => {
    setPage(1);
  }, [rows]);
  const hasActions = Boolean(onEdit || onDelete || extraActions);
  const serverSort = Boolean(onSortChange);
  const activeSortField = serverSort ? sortField : clientSort?.field;
  const activeSortOrder = serverSort
    ? (sortOrder ? (sortOrder === 'asc' ? 'ascend' : 'descend') : undefined)
    : clientSort?.order;
  const antdColumns: ColumnsType<T> = columns.map((column) => ({
    title: column.label,
    key: column.key,
    ...(column.sortable ? {
      sorter: serverSort ? true : (a: T, b: T) =>
        compareRaw((a as Record<string, unknown>)[column.key], (b as Record<string, unknown>)[column.key]),
      sortOrder: activeSortField === column.key ? activeSortOrder : undefined,
    } : {}),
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
  function handleTableChange(sorter: { field?: React.Key | null; order?: 'ascend' | 'descend' | null } | { field?: React.Key | null; order?: 'ascend' | 'descend' | null }[]) {
    const first = Array.isArray(sorter) ? sorter[0] : sorter;
    if (!first?.field) {
      if (serverSort) onSortChange?.(null, null);
      else setClientSort(null);
      return;
    }
    const field = String(first.field);
    const order = first.order === 'descend' ? 'desc' : 'asc';
    if (serverSort) onSortChange?.(field, order);
    else setClientSort({ field, order: first.order === 'descend' ? 'descend' : 'ascend' });
  }
  return (
    <Table<T>
      columns={antdColumns}
      dataSource={keyedRows as T[]}
      rowKey="__rk"
      onChange={(paginationArg, _filters, sorterArg) => { void paginationArg; handleTableChange(sorterArg as never); }}
      pagination={pagination === false ? false : {
        current: page,
        pageSize,
        total: rows.length,
        showSizeChanger: true,
        pageSizeOptions: [10, 20, 50],
        showTotal: (total: number) => t.common.totalRecords.replace('{total}', String(total)),
        onChange: (nextPage: number, nextPageSize: number) => {
          setPage(nextPage);
          setPageSize(nextPageSize);
        },
      }}
      scroll={{ x: 'max-content' }}
      size="small"
      locale={{ emptyText: <Typography.Text type="secondary">{emptyText ?? t.common.noRecords}</Typography.Text> }}
    />
  );
}
