import { useCallback, useEffect, useState } from 'react';
import { historyService } from '../services/history.service';
import { errorMessage } from '../services/api';
import type { HistoryRecord } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Drawer, Flex, Typography } from 'antd';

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
  Complaint: '/complaints',
  Notification: '/notifications',
};

const KNOWN_ACTIONS = [
  'CREATE', 'UPDATE', 'DELETE', 'ACTIVATE', 'REJECT', 'LOCK', 'UNLOCK', 'CANCEL',
  'SUBMIT', 'RECEIVE', 'PROCESS', 'PAY', 'SEND', 'RETRACT', 'ISSUE', 'CLOSE', 'OPEN',
];

export function entityHistoryLink(entityType: string): string | null {
  return ENTITY_LINKS[entityType] ?? null;
}

export default function HistoryPage() {
  const { t } = useLocale();
  const H = t.pages.history;
  const entityLabel = (v: string): string => {
    const key = `type${v}` as keyof typeof H;
    const label = H[key];
    return typeof label === 'string' && label ? label : `${t.common.unknown} (${v})`;
  };
  const actionLabel = (v: string): string => {
    const key = `action${v.charAt(0)}${v.slice(1).toLowerCase()}` as keyof typeof H;
    const label = H[key];
    return typeof label === 'string' && label ? label : `${t.common.unknown} (${v})`;
  };

  const [items, setItems] = useState<HistoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [entityTypeInput, setEntityTypeInput] = useState('');
  const [actionTypeInput, setActionTypeInput] = useState('');
  const [applied, setApplied] = useState<{ entityType: string; actionType: string } | null>(null);
  const [filteredRows, setFilteredRows] = useState<HistoryRecord[] | null>(null);
  const [entityHistory, setEntityHistory] = useState<HistoryRecord[] | null>(null);
  const [entityTitle, setEntityTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (targetPage: number, size: number) => {
    setError(null);
    try {
      const result = await historyService.list(targetPage, size);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    if (applied === null) {
      void loadPage(page, pageSize);
    }
  }, [applied, loadPage, page, pageSize]);

  async function applyFilters() {
    setError(null);
    const entityType = entityTypeInput;
    const actionType = actionTypeInput;
    setApplied({ entityType, actionType });
    setPage(0);
    try {
      if (!entityType && !actionType) {
        setFilteredRows(null);
        return;
      }
      let list: HistoryRecord[];
      if (entityType && actionType) {
        // HIST-02: hai điều kiện áp đồng thời (giao nhau), không bỏ qua ô thứ hai trong im lặng.
        const [byEntity, byAction] = await Promise.all([
          historyService.listByEntityType(entityType),
          historyService.listByActionType(actionType),
        ]);
        const actionIds = new Set(byAction.map((r) => r.id));
        list = byEntity.filter((r) => actionIds.has(r.id));
      } else if (entityType) {
        list = await historyService.listByEntityType(entityType);
      } else {
        list = await historyService.listByActionType(actionType);
      }
      setFilteredRows(list);
      setTotal(list.length);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function clearFilters() {
    setEntityTypeInput('');
    setActionTypeInput('');
    setApplied(null);
    setFilteredRows(null);
    setPage(0);
  }

  async function onViewEntityHistory(row: HistoryRecord) {
    setError(null);
    try {
      setEntityHistory(await historyService.listByEntity(row.entityType, row.entityId));
      setEntityTitle(`${entityLabel(row.entityType)} #${row.entityId}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const filtered = filteredRows !== null;
  const visibleRows = filtered
    ? filteredRows.slice(page * pageSize, page * pageSize + pageSize)
    : items;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const columns = [
    { key: 'entityType', label: H.entity, render: (r: HistoryRecord) => entityLabel(r.entityType) },
    { key: 'entityId', label: H.entityId },
    { key: 'actionType', label: H.action, render: (r: HistoryRecord) => actionLabel(r.actionType) },
    { key: 'timestamp', label: H.timestamp },
    { key: 'performedBy', label: H.performedBy, render: (r: HistoryRecord) => r.performedBy ?? '' },
    { key: 'details', label: H.details, render: (r: HistoryRecord) => r.details ?? '' },
  ];

  return (
    <div>
      <PageHeader title={t.menu.history} />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      <Card style={{ marginBottom: 18 }}>
        <Flex gap={12} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 220 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{H.entityTypeFilter}</Typography.Text>
            <AppSelect aria-label={H.entityTypeFilter} value={entityTypeInput} onChange={(e) => setEntityTypeInput(e.target.value)}>
              <option value="">{H.allEntityTypes}</option>
              {Object.keys(ENTITY_LINKS).map((code) => (
                <option key={code} value={code}>{entityLabel(code)}</option>
              ))}
            </AppSelect>
          </div>
          <div style={{ minWidth: 200 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{H.actionTypeFilter}</Typography.Text>
            <AppSelect aria-label={H.actionTypeFilter} value={actionTypeInput} onChange={(e) => setActionTypeInput(e.target.value)}>
              <option value="">{H.allActionTypes}</option>
              {KNOWN_ACTIONS.map((code) => (
                <option key={code} value={code}>{actionLabel(code)}</option>
              ))}
            </AppSelect>
          </div>
          <Field label={H.pageSize}>
            <AppSelect aria-label={H.pageSize} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void applyFilters()} htmlType="button" type="primary">{H.searchHistory}</Button>
          <Button onClick={clearFilters} htmlType="button">{H.clear}</Button>
        </Flex>
      </Card>
      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          pagination={false}
          columns={columns}
          rows={visibleRows}
          extraActions={(row) => {
            const link = entityHistoryLink(row.entityType);
            return (
              <>
                <Button onClick={() => void onViewEntityHistory(row)} htmlType="button" size="small">
                  {H.viewEntityHistory}
                </Button>
                {link && (
                  <Button href={link} size="small">
                    {H.openList.replace('{entity}', entityLabel(row.entityType))}
                  </Button>
                )}
              </>
            );
          }}
        />
        <Flex gap={12} align="center" wrap="wrap" style={{ marginTop: 12 }}>
          <Button disabled={page <= 0} onClick={() => setPage((c) => Math.max(0, c - 1))} htmlType="button">
            {H.previousPage}
          </Button>
          <Typography.Text>
            {H.pageOf.replace('{page}', String(page + 1)).replace('{totalPages}', String(totalPages)).replace('{total}', String(total))}
          </Typography.Text>
          <Button disabled={page + 1 >= totalPages} onClick={() => setPage((c) => Math.min(totalPages - 1, c + 1))} htmlType="button">
            {H.nextPage}
          </Button>
        </Flex>
      </Card>
      <Drawer
        title={entityHistory ? H.historyOf.replace('{title}', entityTitle) : ''}
        placement="right"
        size={720}
        open={entityHistory !== null}
        onClose={() => setEntityHistory(null)}
        destroyOnHidden
      >
        {entityHistory && entityHistory.length === 0 ? (
          <Typography.Text type="secondary">{H.noEntityHistory}</Typography.Text>
        ) : (
          <ResourceTable
            columns={[
              { key: 'actionType', label: H.action, render: (r: HistoryRecord) => actionLabel(r.actionType) },
              { key: 'timestamp', label: H.timestamp },
              { key: 'performedBy', label: H.performedBy, render: (r: HistoryRecord) => r.performedBy ?? '' },
              { key: 'details', label: H.details, render: (r: HistoryRecord) => r.details ?? '' },
            ]}
            rows={entityHistory ?? []}
          />
        )}
      </Drawer>
    </div>
  );
}
