import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  apartmentService,
  type ApartmentListParams,
  type OwnershipRequest,
} from '../services/apartment.service';
import { householdService } from '../services/household.service';

import { errorMessage } from '../services/api';
import type { Apartment, ApartmentDetail, Ownership, OwnerType } from '../types/domain';
import { OWNER_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import ServerPager from '../components/ServerPager';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { todayIso } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

interface OwnerRowForm extends Omit<OwnershipRequest, 'version' | 'startDate'> {}

const emptyOwnerRow: OwnerRowForm = {
  ownerType: 'INDIVIDUAL', name: '', phoneNumber: '', email: '',
};

type OwnerActionMode = 'add' | 'edit' | 'end' | 'replace';

interface OwnerActionState {
  mode: OwnerActionMode;
  ownershipId?: number;
  version?: number;
  ownerType: OwnerType;
  name: string;
  phoneNumber: string;
  email: string;
  startDate: string;
  endDate: string;
  reason: string;
  confirming: boolean;
  currentOwnerName?: string;
}

export default function ApartmentPage() {
  const { t } = useLocale();
  const A = t.pages.apartments;
  const ownerTypeLabel = (v: string): string =>
    (v === 'INDIVIDUAL' ? A.ownerIndividual : v === 'ORGANIZATION' ? A.ownerOrganization : v);
  const [items, setItems] = useState<Apartment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [sortState, setSortState] = useState<{ field: string; order: 'asc' | 'desc' } | null>(null);

  const [filters, setFilters] = useState({
    apartmentNumber: '', code: '', floor: '', type: '', areaFrom: '', areaTo: '', ownerName: '', occupied: '',
  });
  const [filterErrors, setFilterErrors] = useState<{ floor?: string; areaFrom?: string; areaTo?: string }>({});
  const [appliedFilters, setAppliedFilters] = useState<ApartmentListParams>({});
  const [typeOptions, setTypeOptions] = useState<string[]>([]);

  const [form, setForm] = useState({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: todayIso() });
  const [formErrors, setFormErrors] = useState<{ floor?: string; type?: string }>({});
  const [ownerRows, setOwnerRows] = useState<OwnerRowForm[]>([emptyOwnerRow]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);

  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<ApartmentDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPage, setDetailPage] = useState(0);
  const [detailSize, setDetailSize] = useState(20);
  const [currentHouseholdCode, setCurrentHouseholdCode] = useState<string | null>(null);
  const [ownerAction, setOwnerAction] = useState<OwnerActionState | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await apartmentService.list(page, pageSize, {
        ...appliedFilters,
        ...(sortState ? { sort: `${sortState.field},${sortState.order}` } : {}),
      });
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, pageSize, appliedFilters, sortState]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    apartmentService.listAll().then((all) => {
      if (Array.isArray(all)) {
        setTypeOptions([...new Set(all.map((a) => a.type).filter((x): x is string => Boolean(x)))]);
      }
    }).catch(() => undefined);
  }, []);

  function buildParams(next: typeof filters): ApartmentListParams | null {
    const errors: typeof filterErrors = {};
    if (next.floor.trim()) {
      const floor = Number(next.floor);
      if (!Number.isInteger(floor) || floor < 1) errors.floor = A.floorInvalid;
    }
    const areaFrom = next.areaFrom.trim() ? Number(next.areaFrom) : undefined;
    const areaTo = next.areaTo.trim() ? Number(next.areaTo) : undefined;
    if (areaFrom !== undefined && (!Number.isFinite(areaFrom) || areaFrom <= 0 || areaFrom > 1000)) errors.areaFrom = A.areaInvalid;
    if (areaTo !== undefined && (!Number.isFinite(areaTo) || areaTo <= 0 || areaTo > 1000)) errors.areaTo = A.areaInvalid;
    if (!errors.areaFrom && !errors.areaTo && areaFrom !== undefined && areaTo !== undefined && areaFrom >= areaTo) {
      errors.areaTo = A.areaRangeInvalid;
    }
    setFilterErrors(errors);
    if (Object.keys(errors).length > 0) return null;
    return {
      ...(next.apartmentNumber.trim() ? { apartmentNumber: next.apartmentNumber.trim() } : {}),
      ...(next.code.trim() ? { code: next.code.trim() } : {}),
      ...(next.floor.trim() ? { floor: Number(next.floor) } : {}),
      ...(next.type.trim() ? { type: next.type.trim() } : {}),
      ...(areaFrom !== undefined ? { areaFrom } : {}),
      ...(areaTo !== undefined ? { areaTo } : {}),
      ...(next.ownerName.trim() ? { ownerName: next.ownerName.trim() } : {}),
      ...(next.occupied !== '' ? { occupied: next.occupied === 'true' } : {}),
    };
  }

  // DC-22: tự truy vấn khi điều kiện đổi (debounce); lỗi hiện tại ô trước khi tìm.
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = buildParams(filters);
      if (params) {
        setPage(0);
        setAppliedFilters(params);
      }
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const derivedTypeOptions = useMemo(() => {
    const seen = new Set(typeOptions);
    items.forEach((a) => { if (a.type) seen.add(a.type); });
    return [...seen];
  }, [typeOptions, items]);

  async function save() {
    setError(null);
    setSuccess(null);
    const errors: typeof formErrors = {};
    if (editingId === null) {
      if (!form.floor.trim() || !Number.isInteger(Number(form.floor)) || Number(form.floor) < 1) {
        errors.floor = A.floorInvalid;
      }
      if (!form.type.trim()) errors.type = A.enterField.replace('{field}', t.common.type);
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    try {
      if (editingId === null) {
        const effectiveDate = form.ownerStartDate || todayIso();
        const created = await apartmentService.create({
          apartmentNumber: form.apartmentNumber,
          floor: form.floor.trim() ? Number(form.floor) : undefined,
          type: form.type ? form.type : undefined,
          areaM2: Number(form.areaM2),
          ownerStartDate: effectiveDate,
          owners: ownerRows.map((row) => ({
            ownerType: row.ownerType,
            name: row.name,
            phoneNumber: row.phoneNumber ? row.phoneNumber : undefined,
            email: row.email ? row.email : undefined,
            startDate: effectiveDate,
          })),
        });
        setSuccess(A.createdSummary.replace('{number}', created.apartmentNumber ?? form.apartmentNumber).replace('{code}', created.code ?? '—'));
      } else {
        await apartmentService.update(editingId, {
          apartmentNumber: form.apartmentNumber,
          floor: form.floor.trim() ? Number(form.floor) : undefined,
          type: form.type ? form.type : undefined,
          areaM2: Number(form.areaM2),
          version: editingVersion,
        });
        setSuccess(A.updatedMsg);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: todayIso() });
      setOwnerRows([emptyOwnerRow]);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function startEdit(row: Apartment) {
    setEditingId(row.id);
    setEditingVersion(row.version);
    setForm({
      apartmentNumber: row.apartmentNumber,
      floor: row.floor != null ? String(row.floor) : '',
      type: row.type ?? '',
      areaM2: String(row.areaM2),
      ownerStartDate: '',
    });
    setFormErrors({});
    setFormOpen(true);
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: todayIso() });
    setOwnerRows([emptyOwnerRow]);
    setFormErrors({});
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: todayIso() });
    setOwnerRows([emptyOwnerRow]);
    setFormOpen(false);
  }

  async function viewDetail(id: number, nextPage = detailPage, nextSize = detailSize) {
    setError(null);
    try {
      const loaded = await apartmentService.getDetail(id, nextPage, nextSize);
      setDetail(loaded);
      setDetailOpen(true);
      setOwnerAction(null);
      setCurrentHouseholdCode(null);
      if (loaded.currentHouseholdId) {
        householdService.getById(loaded.currentHouseholdId)
          .then((h) => setCurrentHouseholdCode(h.householdCode))
          .catch(() => undefined);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openOwnerAction(mode: OwnerActionMode, owner?: Ownership) {
    setOwnerAction({
      mode,
      ownershipId: owner?.id,
      version: owner?.version,
      ownerType: owner?.ownerType ?? 'INDIVIDUAL',
      name: mode === 'replace' ? '' : (owner?.name ?? ''),
      phoneNumber: mode === 'replace' ? '' : (owner?.phoneNumber ?? ''),
      email: mode === 'replace' ? '' : (owner?.email ?? ''),
      startDate: owner?.startDate ?? todayIso(),
      endDate: todayIso(),
      reason: '',
      confirming: false,
      currentOwnerName: owner?.name,
    });
  }

  async function submitOwnerAction() {
    if (!detail || !ownerAction) return;
    setError(null);
    setSuccess(null);
    try {
      if (ownerAction.mode === 'add') {
        await apartmentService.addOwnership(detail.id, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          reason: ownerAction.reason.trim() ? ownerAction.reason.trim() : undefined,
        });
        setSuccess(A.ownershipAdded);
      } else if (ownerAction.mode === 'edit' && ownerAction.ownershipId) {
        await apartmentService.updateOwnership(detail.id, ownerAction.ownershipId, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          version: ownerAction.version,
        });
        setSuccess(A.ownershipUpdated);
      } else if (ownerAction.mode === 'end' && ownerAction.ownershipId) {
        await apartmentService.endOwnership(detail.id, ownerAction.ownershipId, {
          endDate: ownerAction.endDate ? ownerAction.endDate : undefined,
          reason: ownerAction.reason.trim() ? ownerAction.reason.trim() : undefined,
          version: ownerAction.version,
        });
        setSuccess(A.ownershipEnded);
      } else if (ownerAction.mode === 'replace' && ownerAction.ownershipId) {
        await apartmentService.replaceOwnership(detail.id, ownerAction.ownershipId, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          reason: ownerAction.reason.trim() ? ownerAction.reason.trim() : undefined,
          version: ownerAction.version,
        });
        setSuccess(A.ownershipReplaced);
      }
      setOwnerAction(null);
      await Promise.all([viewDetail(detail.id, detailPage, detailSize), reload()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const filtersDirty = Object.values(filters).some((v) => v !== '');
  const emptyText = total === 0 ? (filtersDirty ? A.emptyNoMatch : A.emptyNone) : undefined;

  return (
    <div>
      <PageHeader
        title={t.menu.apartments}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {A.newApartment}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Drawer
        title={editingId === null ? A.createTitle : A.editTitle}
        placement="right"
        size={760}
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" onClick={() => void save()}>{editingId === null ? A.createTitle : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void save()}>
          <Divider>{t.common.apartment}</Divider>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            <Field label={A.apartmentNumber}>
              <Input value={form.apartmentNumber} onChange={(e) => setForm({ ...form, apartmentNumber: e.target.value })} required />
            </Field>
            <Field label={A.floor} error={formErrors.floor} required={editingId === null}>
              <Input type="number" min="1" step="1" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} required={editingId === null} />
            </Field>
            <Field label={t.common.type} error={formErrors.type} required={editingId === null}>
              <Input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} required={editingId === null} />
            </Field>
            <Field label={A.areaLabel}>
              <Input type="number" step="0.1" min="0" value={form.areaM2} onChange={(e) => setForm({ ...form, areaM2: e.target.value })} required />
            </Field>
            {editingId === null && (
              <Field label={A.ownersEffectiveDate} help={A.ownersStartHint}>
                <AppDatePicker value={form.ownerStartDate} onChange={(e) => setForm({ ...form, ownerStartDate: e.target.value })} />
              </Field>
            )}
          </div>
          {editingId === null && (
            <>
              <Typography.Title level={3} style={{ marginTop: 0 }}>{A.initialOwners}</Typography.Title>
              {ownerRows.map((row, index) => (
                <div key={index}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, alignItems: 'end' }}>
                    <Field label={A.ownerType}>
                      <AppSelect
                        value={row.ownerType}
                        onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, ownerType: e.target.value as OwnerType } : r)))}
                      >
                        {OWNER_TYPES.map((ot) => <option key={ot} value={ot}>{ownerTypeLabel(ot)}</option>)}
                      </AppSelect>
                    </Field>
                    <Field label={A.ownerName}>
                      <Input value={row.name} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)))} required />
                    </Field>
                    <Field label={A.ownerPhone}>
                      <Input value={row.phoneNumber ?? ''} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, phoneNumber: e.target.value } : r)))} />
                    </Field>
                    <Field label={A.ownerEmail}>
                      <Input value={row.email ?? ''} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, email: e.target.value } : r)))} />
                    </Field>
                  </div>
                  <Button
                    onClick={() => setOwnerRows((rows) => rows.filter((_, i) => i !== index))}
                    htmlType="button"
                    size="small"
                    danger
                    type="text"
                  >
                    {A.removeOwner}
                  </Button>
                </div>
              ))}
              <Button
                onClick={() => setOwnerRows((rows) => [...rows, emptyOwnerRow])}
                htmlType="button"
                size="small"
              >
                {A.addOwner}
              </Button>
            </>
          )}
        </Form>
      </Drawer>

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 150 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.apartmentNumber}</Typography.Text>
            <Input aria-label={A.apartmentNumber} placeholder={A.apartmentNumber} value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          </div>
          <div style={{ minWidth: 190 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.codeExactFilter}</Typography.Text>
            <Input aria-label={A.codeExactFilter} placeholder={A.codeExactFilter} value={filters.code} onChange={(e) => setFilters({ ...filters, code: e.target.value })} />
          </div>
          <div style={{ minWidth: 110 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.floor}</Typography.Text>
            <Input aria-label={A.floor} placeholder={A.floor} type="number" min="1" step="1" value={filters.floor} onChange={(e) => setFilters({ ...filters, floor: e.target.value })} status={filterErrors.floor ? 'error' : undefined} />
            {filterErrors.floor && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{filterErrors.floor}</Typography.Text>}
          </div>
          <div style={{ minWidth: 140 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.typeCatalog}</Typography.Text>
            {derivedTypeOptions.length > 0 ? (
              <AppSelect aria-label={A.typeCatalog} placeholder={A.typeCatalog} value={filters.type || undefined} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
                {derivedTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
              </AppSelect>
            ) : (
              <Input aria-label={A.typeCatalog} placeholder={A.typeCatalog} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} />
            )}
          </div>
          <div style={{ minWidth: 130 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.areaFrom}</Typography.Text>
            <Input aria-label={A.areaFrom} placeholder={A.areaFrom} type="number" min="0" value={filters.areaFrom} onChange={(e) => setFilters({ ...filters, areaFrom: e.target.value })} status={filterErrors.areaFrom ? 'error' : undefined} />
            {filterErrors.areaFrom && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{filterErrors.areaFrom}</Typography.Text>}
          </div>
          <div style={{ minWidth: 130 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.areaTo}</Typography.Text>
            <Input aria-label={A.areaTo} placeholder={A.areaTo} type="number" min="0" value={filters.areaTo} onChange={(e) => setFilters({ ...filters, areaTo: e.target.value })} status={filterErrors.areaTo ? 'error' : undefined} />
            {filterErrors.areaTo && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{filterErrors.areaTo}</Typography.Text>}
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.ownerName}</Typography.Text>
            <Input aria-label={A.ownerName} placeholder={A.ownerName} value={filters.ownerName} onChange={(e) => setFilters({ ...filters, ownerName: e.target.value })} />
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{A.apartmentStatus}</Typography.Text>
            <AppSelect aria-label={A.apartmentStatus} value={filters.occupied} onChange={(e) => setFilters({ ...filters, occupied: e.target.value })}>
              <option value="">{A.allOccupancy}</option>
              <option value="true">{A.occupied}</option>
              <option value="false">{A.empty}</option>
            </AppSelect>
          </div>
          <Button
            onClick={() => {
              setFilters({ apartmentNumber: '', code: '', floor: '', type: '', areaFrom: '', areaTo: '', ownerName: '', occupied: '' });
              setAppliedFilters({});
              setFilterErrors({});
              setPage(0);
            }}
            disabled={!filtersDirty}
            htmlType="button"
          >
            {t.common.clear}
          </Button>
        </Flex>
      </Card>
      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          pagination={false}
          emptyText={emptyText}
          sortField={sortState?.field ?? null}
          sortOrder={sortState?.order ?? null}
          onSortChange={(field, order) => {
            setPage(0);
            setSortState(field && order ? { field, order } : null);
          }}
          columns={[
            { key: 'apartmentNumber', label: t.common.apartment, sortable: true },
            { key: 'code', label: t.common.code, sortable: true, render: (r) => r.code ?? '' },
            { key: 'floor', label: A.floor, sortable: true, render: (r) => r.floor ?? '' },
            { key: 'type', label: t.common.type, sortable: true, render: (r) => r.type ?? '' },
            { key: 'areaM2', label: A.areaM2, sortable: true },
            { key: 'occupied', label: A.apartmentStatus, render: (r) => (r.occupied ? A.occupied : A.empty) },
            {
              key: 'activeOwners', label: A.activeOwners,
              render: (r) => (r.activeOwners ?? []).map((o) => o.name).join(', '),
            },
          ]}
          rows={items}
          onEdit={startEdit}
          extraActions={(row) => (
            <Button onClick={() => { setDetailPage(0); void viewDetail(row.id, 0, detailSize); }} htmlType="button" size="small">{t.common.view}</Button>
          )}
        />
        <ServerPager
          page={page}
          pageSize={pageSize}
          total={total}
          onChange={(nextPage, nextSize) => { setPage(nextPage); setPageSize(nextSize); }}
        />
      </Card>

      <Drawer
        title={detail ? A.detailTitle.replace('{number}', detail.apartmentNumber) : ''}
        placement="right"
        size={800}
        open={detailOpen && detail !== null}
        onClose={() => { setDetailOpen(false); setOwnerAction(null); }}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.code}>{detail.code ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={A.floor}>{detail.floor ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={t.common.type}>{detail.type ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={A.area}>{detail.areaM2} m²</Descriptions.Item>
              <Descriptions.Item label={A.apartmentStatus}>{detail.occupied ? A.occupied : A.empty}</Descriptions.Item>
            </Descriptions>
            {detail.occupied ? (
              <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
                <Descriptions.Item label={A.livingHousehold}>
                  {currentHouseholdCode ?? detail.apartmentNumber}
                </Descriptions.Item>
                <Descriptions.Item label={A.headOfHousehold}>{detail.currentHeadName ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={t.common.phone}>{detail.currentHouseholdPhoneNumber ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={t.common.email}>{detail.currentHouseholdContactEmail ?? '—'}</Descriptions.Item>
              </Descriptions>
            ) : (
              <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>{A.noHousehold}</Typography.Text>
            )}

            <Typography.Title level={3} style={{ marginTop: 0 }}>{A.activeOwners}</Typography.Title>
            <ResourceTable
              columns={[
                { key: 'name', label: t.common.name },
                { key: 'ownerType', label: t.common.type, render: (r) => ownerTypeLabel(r.ownerType) },
                { key: 'phoneNumber', label: t.common.phone, render: (r) => r.phoneNumber ?? '' },
                { key: 'email', label: t.common.email, render: (r) => r.email ?? '' },
                { key: 'startDate', label: A.start },
              ]}
              rows={detail.activeOwners}
              extraActions={(row) => (
                <>
                  <Button
                    onClick={() => openOwnerAction('edit', row)}
                    htmlType="button"
                    size="small"
                    type="primary"
                  >
                    {A.editOwnership}
                  </Button>
                  {detail.activeOwners.length > 1 && (
                    <Button
                      onClick={() => openOwnerAction('end', row)}
                      htmlType="button"
                      size="small"
                      danger
                    >
                      {A.endOwnership}
                    </Button>
                  )}
                  <Button onClick={() => openOwnerAction('replace', row)} htmlType="button" size="small">{A.replaceOwnership}</Button>
                </>
              )}
            />
            {detail.activeOwners.length <= 1 && (
              <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>{A.endOnlyWhenMultiple}</Typography.Text>
            )}
            <Button
              onClick={() => openOwnerAction('add')}
              htmlType="button"
              size="small"
              type="primary"
              style={{ marginTop: 12 }}
            >
              {A.addOwnership}
            </Button>

            <Typography.Title level={3} style={{ marginTop: 16 }}>{A.ownershipHistory}</Typography.Title>
            <ResourceTable
              pagination={false}
              columns={[
                { key: 'name', label: t.common.name },
                { key: 'ownerType', label: t.common.type, render: (r) => ownerTypeLabel(r.ownerType) },
                { key: 'startDate', label: A.start },
                { key: 'effectiveEndDate', label: A.effectiveEnd, render: (r) => r.effectiveEndDate ?? r.endDate ?? '' },
                { key: 'createdBy', label: A.performedBy, render: (r) => r.createdBy ?? '' },
                { key: 'reason', label: A.reason, render: (r) => r.endReason ?? r.reason ?? '' },
              ]}
              rows={detail.ownershipHistory.content}
            />
            <ServerPager
              page={detailPage}
              pageSize={detailSize}
              total={detail.ownershipHistory.totalElements}
              onChange={(nextPage, nextSize) => {
                setDetailPage(nextPage);
                setDetailSize(nextSize);
                void viewDetail(detail.id, nextPage, nextSize);
              }}
            />
          </>
        )}
      </Drawer>

      {ownerAction && (
        <Modal
          open
          title={(
            <>
              {ownerAction.mode === 'add' && A.addOwnership}
              {ownerAction.mode === 'edit' && A.editOwnership}
              {ownerAction.mode === 'end' && A.endOwnership}
              {ownerAction.mode === 'replace' && A.replaceOwnership}
            </>
          )}
          onCancel={() => setOwnerAction(null)}
          footer={null}
          destroyOnHidden
        >
          {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={error} />}
          {!ownerAction.confirming ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(ownerAction.mode === 'replace' || ownerAction.mode === 'add' || ownerAction.mode === 'edit') && (
                <>
                  {ownerAction.mode !== 'edit' && (
                    <Field label={A.ownerType}>
                      <AppSelect value={ownerAction.ownerType} onChange={(e) => setOwnerAction({ ...ownerAction, ownerType: e.target.value as OwnerType })}>
                        {OWNER_TYPES.map((ot) => <option key={ot} value={ot}>{ownerTypeLabel(ot)}</option>)}
                      </AppSelect>
                    </Field>
                  )}
                  {ownerAction.mode === 'edit' && (
                    <Typography.Text type="secondary">
                      {A.ownerType}: {ownerTypeLabel(ownerAction.ownerType)}
                    </Typography.Text>
                  )}
                  <Field label={ownerAction.mode === 'replace' ? A.newOwnerName : A.ownerName}>
                    <Input
                      value={ownerAction.name}
                      onChange={(e) => setOwnerAction({ ...ownerAction, name: e.target.value })} required
                    />
                  </Field>
                  <Field label={A.ownerPhone}>
                    <Input value={ownerAction.phoneNumber} onChange={(e) => setOwnerAction({ ...ownerAction, phoneNumber: e.target.value })} />
                  </Field>
                  <Field label={A.ownerEmail}>
                    <Input value={ownerAction.email} onChange={(e) => setOwnerAction({ ...ownerAction, email: e.target.value })} />
                  </Field>
                  {ownerAction.mode !== 'edit' && (
                    <Field label={A.startDate}>
                      <AppDatePicker value={ownerAction.startDate} onChange={(e) => setOwnerAction({ ...ownerAction, startDate: e.target.value })} required />
                    </Field>
                  )}
                </>
              )}
              {ownerAction.mode === 'end' && (
                <Field label={A.ownershipEndDate}>
                  <AppDatePicker value={ownerAction.endDate} onChange={(e) => setOwnerAction({ ...ownerAction, endDate: e.target.value })} />
                </Field>
              )}
              {(ownerAction.mode === 'end' || ownerAction.mode === 'replace' || ownerAction.mode === 'add') && (
                <Field label={A.reason}>
                  <Input
                    maxLength={500} value={ownerAction.reason}
                    onChange={(e) => setOwnerAction({ ...ownerAction, reason: e.target.value })}
                  />
                </Field>
              )}
              <Flex gap={8}>
                <Button
                  type="primary"
                  disabled={ownerAction.mode !== 'end' && !ownerAction.name.trim()}
                  onClick={() => {
                    if (ownerAction.mode === 'end' || ownerAction.mode === 'replace') {
                      setOwnerAction({ ...ownerAction, confirming: true });
                    } else {
                      void submitOwnerAction();
                    }
                  }}
                >
                  {ownerAction.mode === 'add' && A.createOwnership}
                  {ownerAction.mode === 'edit' && A.saveOwnership}
                  {ownerAction.mode === 'end' && A.confirmEndOwnership}
                  {ownerAction.mode === 'replace' && A.confirmReplaceOwnership}
                </Button>
                <Button onClick={() => setOwnerAction(null)} htmlType="button">{t.common.cancel}</Button>
              </Flex>
            </div>
          ) : (
            <div>
              <Descriptions column={1} size="small" bordered style={{ marginBottom: 12 }}>
                <Descriptions.Item label={A.ownerName}>{ownerAction.currentOwnerName ?? '—'}</Descriptions.Item>
                {ownerAction.mode === 'replace' && (
                  <>
                    <Descriptions.Item label={A.newOwnerName}>{ownerAction.name}</Descriptions.Item>
                    <Descriptions.Item label={A.startDate}>{ownerAction.startDate}</Descriptions.Item>
                  </>
                )}
                {ownerAction.mode === 'end' && (
                  <>
                    <Descriptions.Item label={A.ownershipEndDate}>{ownerAction.endDate || todayIso()}</Descriptions.Item>
                    <Descriptions.Item label={A.activeOwners}>{Math.max(0, (detail?.activeOwners.length ?? 1) - 1)}</Descriptions.Item>
                  </>
                )}
                <Descriptions.Item label={A.reason}>{ownerAction.reason || '—'}</Descriptions.Item>
              </Descriptions>
              <Flex gap={8}>
                <Button type="primary" danger={ownerAction.mode === 'end'} onClick={() => void submitOwnerAction()}>
                  {ownerAction.mode === 'end' ? A.confirmEndOwnership : A.confirmReplaceOwnership}
                </Button>
                <Button onClick={() => setOwnerAction({ ...ownerAction, confirming: false })} htmlType="button">{t.common.back}</Button>
              </Flex>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
