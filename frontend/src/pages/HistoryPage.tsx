import { useCallback, useEffect, useState } from 'react';
import { historyService } from '../services/history.service';
import { errorMessage } from '../services/api';
import type { HistoryRecord } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Input, Typography } from 'antd';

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
  const { t } = useLocale();
  const H = t.pages.history;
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
      <PageHeader title={t.menu.history} />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={H.entityTypeFilter}>
            <Input placeholder={H.entityTypePlaceholder} value={entityType}
              onChange={(e) => { setEntityType(e.target.value); setPage(0); }} />
          </Field>
          <Field label={H.actionTypeFilter}>
            <Input placeholder={H.actionTypePlaceholder} value={actionType}
              onChange={(e) => { setActionType(e.target.value); setPage(0); }} />
          </Field>
          <Field label={H.pageSize}>
            <AppSelect value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void load(0, pageSize)} htmlType='button' type='primary'>{H.filter}</Button>
          <Button
            onClick={() => { setEntityType(''); setActionType(''); setPage(0); }}
            htmlType='button'>
            {H.clear}
          </Button>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          pagination={false}
          columns={[
            { key: 'entityType', label: H.entity },
            { key: 'entityId', label: H.entityId },
            { key: 'actionType', label: H.action },
            { key: 'timestamp', label: H.timestamp },
            { key: 'performedBy', label: H.performedBy, render: (r) => r.performedBy ?? '' },
            { key: 'details', label: H.details, render: (r) => r.details ?? '' },
          ]}
          rows={items}
          extraActions={(row) => {
            const link = entityHistoryLink(row.entityType);
            return (
              <>
                <Button onClick={() => void onViewEntityHistory(row)} htmlType='button' size='small'>
                  {H.viewEntityHistory}
                </Button>
                {link && (
                  <Button href={link} size='small'>
                    {H.openEntity.replace('{entity}', row.entityType)}
                  </Button>
                )}
              </>
            );
          }}
        />
        {!filtered && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Button
              disabled={page <= 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
              htmlType='button'>
              {H.previousPage}
            </Button>
            <span>{H.pageOf.replace('{page}', String(page + 1)).replace('{totalPages}', String(totalPages)).replace('{total}', String(total))}</span>
            <Button
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
              htmlType='button'>
              {H.nextPage}
            </Button>
          </div>
        )}
      </Card>
      {entityHistory.length > 0 && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{H.historyOf.replace('{title}', entityTitle)}</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'actionType', label: H.action },
              { key: 'timestamp', label: H.timestamp },
              { key: 'performedBy', label: H.performedBy, render: (r) => r.performedBy ?? '' },
              { key: 'details', label: H.details, render: (r) => r.details ?? '' },
            ]}
            rows={entityHistory}
          />
        </Card>
      )}
    </div>
  );
}
