import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { historyService } from '../services/history.service';
import { errorMessage } from '../services/api';
import type { HistoryRecord } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

const ENTITY_LINKS: Record<string, string> = {
  Household: '/households',
  Resident: '/residents',
  Apartment: '/apartments',
  Vehicle: '/vehicles',
  Donation: '/donations',
  DonationCampaign: '/donation-campaigns',
  DonationType: '/donation-types',
  FeeCollection: '/fees',
  FeeBatch: '/fee-batches',
  FeeType: '/fees',
  Invoice: '/invoices',
  PopulationChange: '/population-changes',
  UtilityBill: '/utility-bills',
  VehicleFee: '/vehicle-fees',
  ParkingSlot: '/parking-slots',
  User: '/users',
  AppUser: '/users',
};

export function entityHistoryLink(entityType: string): string | null {
  return ENTITY_LINKS[entityType] ?? null;
}

export default function HistoryPage() {
  const [items, setItems] = useState<HistoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [entityType, setEntityType] = useState('');
  const [actionType, setActionType] = useState('');
  const [filtered, setFiltered] = useState(false);
  const [entityHistory, setEntityHistory] = useState<HistoryRecord[]>([]);
  const [entityTitle, setEntityTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (targetPage: number, size: number) => {
    setError(null);
    try {
      if (entityType.trim()) {
        const list = await historyService.listByEntityType(entityType.trim());
        setItems(list);
        setTotal(list.length);
        setFiltered(true);
      } else if (actionType.trim()) {
        const list = await historyService.listByActionType(actionType.trim());
        setItems(list);
        setTotal(list.length);
        setFiltered(true);
      } else {
        const result = await historyService.list(targetPage, size);
        setItems(result.content);
        setTotal(result.totalElements);
        setFiltered(false);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [entityType, actionType]);

  useEffect(() => {
    void load(page, pageSize);
  }, [load, page, pageSize]);

  async function onViewEntityHistory(row: HistoryRecord) {
    setError(null);
    try {
      setEntityHistory(await historyService.listByEntity(row.entityType, row.entityId));
      setEntityTitle(`${row.entityType} #${row.entityId}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <h1 className="page-title">History</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <div className="form-grid">
          <Field label="Entity type filter">
            <input placeholder="Entity type (e.g. Household)" value={entityType}
              onChange={(e) => { setEntityType(e.target.value); setPage(0); }} />
          </Field>
          <Field label="Action type filter">
            <input placeholder="Action type (CREATE/UPDATE/DELETE)" value={actionType}
              onChange={(e) => { setActionType(e.target.value); setPage(0); }} />
          </Field>
          <Field label="Page size">
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void load(0, pageSize)}>Filter</button>
          <button
            className="btn secondary" type="button"
            onClick={() => { setEntityType(''); setActionType(''); setPage(0); }}
          >
            Clear
          </button>
        </div>
        <ResourceTable
          columns={[
            { key: 'entityType', label: 'Entity' },
            { key: 'entityId', label: 'Entity ID' },
            { key: 'actionType', label: 'Action' },
            { key: 'timestamp', label: 'Timestamp' },
            { key: 'performedBy', label: 'Performed by', render: (r) => r.performedBy ?? '' },
            { key: 'details', label: 'Details', render: (r) => r.details ?? '' },
          ]}
          rows={items}
          extraActions={(row) => {
            const link = entityHistoryLink(row.entityType);
            return (
              <>
                <button type="button" className="btn small secondary" onClick={() => void onViewEntityHistory(row)}>
                  View entity history
                </button>
                {link && (
                  <Link className="btn small secondary" to={link}>
                    Open {row.entityType}
                  </Link>
                )}
              </>
            );
          }}
        />
        {!filtered && (
          <div className="form-grid">
            <button
              className="btn secondary" type="button" disabled={page <= 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
            >
              Previous page
            </button>
            <span>Page {page + 1} of {totalPages} ({total} records)</span>
            <button
              className="btn secondary" type="button" disabled={page + 1 >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
            >
              Next page
            </button>
          </div>
        )}
      </div>
      {entityHistory.length > 0 && (
        <div className="panel">
          <h2>History of {entityTitle}</h2>
          <ResourceTable
            columns={[
              { key: 'actionType', label: 'Action' },
              { key: 'timestamp', label: 'Timestamp' },
              { key: 'performedBy', label: 'Performed by', render: (r) => r.performedBy ?? '' },
              { key: 'details', label: 'Details', render: (r) => r.details ?? '' },
            ]}
            rows={entityHistory}
          />
        </div>
      )}
    </div>
  );
}
