import { useEffect, useState } from 'react';
import { historyService } from '../services/history.service';
import { errorMessage } from '../services/api';
import type { HistoryRecord } from '../types/domain';
import ResourceTable from '../components/ResourceTable';

export default function HistoryPage() {
  const [items, setItems] = useState<HistoryRecord[]>([]);
  const [entityType, setEntityType] = useState('');
  const [actionType, setActionType] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      if (entityType.trim()) {
        setItems(await historyService.listByEntityType(entityType.trim()));
      } else if (actionType.trim()) {
        setItems(await historyService.listByActionType(actionType.trim()));
      } else {
        setItems((await historyService.list(0, 100)).content);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <h1 className="page-title">History</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <div className="toolbar">
          <input placeholder="Entity type (e.g. Household)" value={entityType}
            onChange={(e) => setEntityType(e.target.value)} />
          <input placeholder="Action type (CREATE/UPDATE/DELETE)" value={actionType}
            onChange={(e) => setActionType(e.target.value)} />
          <button className="btn" type="button" onClick={() => void load()}>Filter</button>
          <button className="btn secondary" type="button" onClick={() => { setEntityType(''); setActionType(''); }}>
            Clear
          </button>
        </div>
        <ResourceTable
          columns={[
            { key: 'entityType', label: 'Entity' },
            { key: 'entityId', label: 'Entity ID' },
            { key: 'actionType', label: 'Action' },
            { key: 'timestamp', label: 'Timestamp' },
          ]}
          rows={items}
        />
      </div>
    </div>
  );
}
