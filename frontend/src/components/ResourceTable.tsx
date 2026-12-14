import type { ReactNode } from 'react';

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
  if (rows.length === 0) {
    return <p className="empty">No records yet.</p>;
  }
  // Bảng nhiều cột (vd Users/History với cột Actions nowrap) cuộn ngang trong panel
  // thay vì tràn ra ngoài viền panel.
  return (
    <div style={{ overflowX: 'auto' }}>
    <table className="table">
      <thead>
        <tr>
          {columns.map((column) => <th key={column.key}>{column.label}</th>)}
          {(onEdit || onDelete || extraActions) && <th>Actions</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            {columns.map((column) => (
              <td key={column.key}>
                {column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? '')}
              </td>
            ))}
            {(onEdit || onDelete || extraActions) && (
              <td className="actions-cell">
                {extraActions?.(row)}
                {onEdit && (
                  <button type="button" className="btn small" onClick={() => onEdit(row)}>Edit</button>
                )}
                {onDelete && (
                  <button type="button" className="btn small danger" onClick={() => onDelete(row)}>Delete</button>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
