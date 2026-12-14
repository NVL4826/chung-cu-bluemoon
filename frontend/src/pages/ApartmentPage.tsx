import { useCallback, useEffect, useState } from 'react';

import {
  apartmentService,
  type ApartmentListParams,
  type OwnershipRequest,
} from '../services/apartment.service';

import { errorMessage } from '../services/api';
import type { Apartment, ApartmentDetail, Ownership, OwnerType } from '../types/domain';
import { OWNER_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Flex, Input, Typography, Modal, Form } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
interface OwnerRowForm extends Omit<OwnershipRequest, 'version'> {}

const emptyOwnerRow: OwnerRowForm = {
  ownerType: 'INDIVIDUAL', name: '', phoneNumber: '', email: '', startDate: '',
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
}

export default function ApartmentPage() {
  const { t } = useLocale();
  const ownerTypeLabel = (v: string): string =>
    (v === 'INDIVIDUAL' ? t.pages.apartments.ownerIndividual : v === 'ORGANIZATION' ? t.pages.apartments.ownerOrganization : v);
  const [items, setItems] = useState<Apartment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    apartmentNumber: '', code: '', floor: '', type: '', areaFrom: '', areaTo: '', ownerName: '', occupied: '',
  });
  const [appliedFilters, setAppliedFilters] = useState<ApartmentListParams>({});

  const [form, setForm] = useState({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
  const [ownerRows, setOwnerRows] = useState<OwnerRowForm[]>([emptyOwnerRow]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);

  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<ApartmentDetail | null>(null);
  const [ownerAction, setOwnerAction] = useState<OwnerActionState | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await apartmentService.list(page, 20, appliedFilters);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, appliedFilters]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function applyFilters() {
    setPage(0);
    setAppliedFilters({
      ...(filters.apartmentNumber.trim() ? { apartmentNumber: filters.apartmentNumber.trim() } : {}),
      ...(filters.code.trim() ? { code: filters.code.trim() } : {}),
      ...(filters.floor.trim() ? { floor: Number(filters.floor) } : {}),
      ...(filters.type.trim() ? { type: filters.type.trim() } : {}),
      ...(filters.areaFrom.trim() ? { areaFrom: Number(filters.areaFrom) } : {}),
      ...(filters.areaTo.trim() ? { areaTo: Number(filters.areaTo) } : {}),
      ...(filters.ownerName.trim() ? { ownerName: filters.ownerName.trim() } : {}),
      ...(filters.occupied !== '' ? { occupied: filters.occupied === 'true' } : {}),
    });
  }

  async function save() {
    setError(null);
    setSuccess(null);
    try {
      if (editingId === null) {
        await apartmentService.create({
          apartmentNumber: form.apartmentNumber,
          floor: form.floor.trim() ? Number(form.floor) : undefined,
          type: form.type ? form.type : undefined,
          areaM2: Number(form.areaM2),
          ownerStartDate: form.ownerStartDate ? form.ownerStartDate : undefined,
          owners: ownerRows.map((row) => ({
            ownerType: row.ownerType,
            name: row.name,
            phoneNumber: row.phoneNumber ? row.phoneNumber : undefined,
            email: row.email ? row.email : undefined,
            startDate: row.startDate,
          })),
        });
        setSuccess(t.pages.apartments.created);
      } else {
        await apartmentService.update(editingId, {
          apartmentNumber: form.apartmentNumber,
          floor: form.floor.trim() ? Number(form.floor) : undefined,
          type: form.type ? form.type : undefined,
          areaM2: Number(form.areaM2),
          version: editingVersion,
        });
        setSuccess(t.pages.apartments.updatedMsg);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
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
    setFormOpen(true);
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
    setOwnerRows([emptyOwnerRow]);
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ apartmentNumber: '', floor: '', type: '', areaM2: '', ownerStartDate: '' });
    setOwnerRows([emptyOwnerRow]);
    setFormOpen(false);
  }

  async function viewDetail(id: number) {
    setError(null);
    try {
      setDetail(await apartmentService.getDetail(id, 0, 20));
      setOwnerAction(null);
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
      name: owner?.name ?? '',
      phoneNumber: owner?.phoneNumber ?? '',
      email: owner?.email ?? '',
      startDate: owner?.startDate ?? '',
      endDate: '',
      reason: '',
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
        });
        setSuccess(t.pages.apartments.ownershipAdded);
      } else if (ownerAction.mode === 'edit' && ownerAction.ownershipId) {
        await apartmentService.updateOwnership(detail.id, ownerAction.ownershipId, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          version: ownerAction.version,
        });
        setSuccess(t.pages.apartments.ownershipUpdated);
      } else if (ownerAction.mode === 'end' && ownerAction.ownershipId) {
        await apartmentService.endOwnership(detail.id, ownerAction.ownershipId, {
          endDate: ownerAction.endDate ? ownerAction.endDate : undefined,
          reason: ownerAction.reason,
          version: ownerAction.version,
        });
        setSuccess(t.pages.apartments.ownershipEnded);
      } else if (ownerAction.mode === 'replace' && ownerAction.ownershipId) {
        await apartmentService.replaceOwnership(detail.id, ownerAction.ownershipId, {
          ownerType: ownerAction.ownerType,
          name: ownerAction.name,
          phoneNumber: ownerAction.phoneNumber ? ownerAction.phoneNumber : undefined,
          email: ownerAction.email ? ownerAction.email : undefined,
          startDate: ownerAction.startDate,
          reason: ownerAction.reason,
          version: ownerAction.version,
        });
        setSuccess(t.pages.apartments.ownershipReplaced);
      }
      setOwnerAction(null);
      await Promise.all([viewDetail(detail.id), reload()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.apartments}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.apartments.newApartment}
          </Button>
        }
      />
      {error && !formOpen && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={success}></Alert>}

      <Drawer
        title={editingId === null ? t.pages.apartments.createTitle : t.pages.apartments.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{editingId === null ? t.pages.apartments.createTitle : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={error}></Alert>}
        <Form layout="vertical" onFinish={() => void save()}>
          <Divider>{t.common.apartment}</Divider>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.pages.apartments.apartmentNumber}>
              <Input value={form.apartmentNumber} onChange={(e) => setForm({ ...form, apartmentNumber: e.target.value })} required />
            </Field>
            <Field label={t.pages.apartments.floor}>
              <Input type="number" min="1" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} />
            </Field>
            <Field label={t.common.type}>
              <Input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} />
            </Field>
            <Field label={t.pages.apartments.areaLabel}>
              <Input type="number" step="0.1" min="0" value={form.areaM2} onChange={(e) => setForm({ ...form, areaM2: e.target.value })} required />
            </Field>
            {editingId === null && (
              <Field label={t.pages.apartments.ownersEffectiveDate}>
                <AppDatePicker value={form.ownerStartDate} onChange={(e) => setForm({ ...form, ownerStartDate: e.target.value })} />
              </Field>
            )}
          </div>
          {editingId === null && (
            <>
              <Typography.Title
                level={3}
                style={{
                  marginTop: 0
                }}>{t.pages.apartments.initialOwners}</Typography.Title>
              {ownerRows.map((row, index) => (
                <div key={index} style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                  alignItems: 'end'
                }}>
                  <Field label={t.pages.apartments.ownerType}>
                    <AppSelect
                      value={row.ownerType}
                      onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, ownerType: e.target.value as OwnerType } : r)))}
                    >
                      {OWNER_TYPES.map((ot) => <option key={ot} value={ot}>{ownerTypeLabel(ot)}</option>)}
                    </AppSelect>
                  </Field>
                  <Field label={t.pages.apartments.ownerName}>
                    <Input value={row.name} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)))} required />
                  </Field>
                  <Field label={t.pages.apartments.ownerPhone}>
                    <Input value={row.phoneNumber ?? ''} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, phoneNumber: e.target.value } : r)))} />
                  </Field>
                  <Field label={t.pages.apartments.ownerEmail}>
                    <Input value={row.email ?? ''} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, email: e.target.value } : r)))} />
                  </Field>
                  <Field label={t.pages.apartments.startDate}>
                    <AppDatePicker value={row.startDate} onChange={(e) => setOwnerRows((rows) => rows.map((r, i) => (i === index ? { ...r, startDate: e.target.value } : r)))} required />
                  </Field>
                  <Button
                    onClick={() => setOwnerRows((rows) => rows.filter((_, i) => i !== index))}
                    htmlType='button'
                    size='small'
                    danger>
                    {t.pages.apartments.removeOwner}
                  </Button>
                </div>
              ))}
              <Button
                onClick={() => setOwnerRows((rows) => [...rows, emptyOwnerRow])} htmlType='button'
                size='small'
              >
                {t.pages.apartments.addOwner}
              </Button>
            </>
          )}
        </Form>
      </Drawer>

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap'
        }}>
          <Input placeholder={t.pages.apartments.apartmentNumber} value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          <Input placeholder={t.common.code} value={filters.code} onChange={(e) => setFilters({ ...filters, code: e.target.value })} />
          <Input placeholder={t.pages.apartments.floor} type="number" min="1" value={filters.floor} onChange={(e) => setFilters({ ...filters, floor: e.target.value })} />
          <Input placeholder={t.common.type} value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} />
          <Input placeholder={t.pages.apartments.areaFrom} type="number" min="0" value={filters.areaFrom} onChange={(e) => setFilters({ ...filters, areaFrom: e.target.value })} />
          <Input placeholder={t.pages.apartments.areaTo} type="number" min="0" value={filters.areaTo} onChange={(e) => setFilters({ ...filters, areaTo: e.target.value })} />
          <Input placeholder={t.pages.apartments.ownerName} value={filters.ownerName} onChange={(e) => setFilters({ ...filters, ownerName: e.target.value })} />
          <AppSelect aria-label={t.pages.apartments.occupied} value={filters.occupied} onChange={(e) => setFilters({ ...filters, occupied: e.target.value })}>
            <option value="">{t.pages.apartments.allOccupancy}</option>
            <option value="true">{t.pages.apartments.occupied}</option>
            <option value="false">{t.pages.apartments.empty}</option>
          </AppSelect>
          <Button onClick={applyFilters} htmlType='button' type='primary'>{t.common.search}</Button>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          pagination={false}
          columns={[
            { key: 'apartmentNumber', label: t.common.apartment },
            { key: 'code', label: t.common.code },
            { key: 'floor', label: t.pages.apartments.floor, render: (r) => r.floor ?? '' },
            { key: 'type', label: t.common.type, render: (r) => r.type ?? '' },
            { key: 'areaM2', label: t.pages.apartments.areaM2 },
            { key: 'occupied', label: t.pages.apartments.occupied, render: (r) => (r.occupied ? t.common.yes : t.common.no) },
            {
              key: 'activeOwners', label: t.pages.apartments.activeOwners,
              render: (r) => (r.activeOwners ?? []).map((o) => o.name).join(', '),
            },
          ]}
          rows={items}
          onEdit={startEdit}
          extraActions={(row) => (
            <Button onClick={() => void viewDetail(row.id)} htmlType='button' size='small'>{t.common.view}</Button>
          )}
        />
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginTop: 12,
          fontSize: 14
        }}>
          <Button disabled={page === 0} onClick={() => setPage(page - 1)} htmlType='button' size='small'>{t.common.previous}</Button>
          <span>{t.pages.apartments.pageOf.replace('{page}', String(page + 1)).replace('{total}', String(total))}</span>
          <Button disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)} htmlType='button' size='small'>{t.common.next}</Button>
        </div>
      </Card>

      {detail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.apartments.detailTitle.replace('{number}', detail.apartmentNumber)}</Typography.Title>
          <p>
            {t.common.code}: {detail.code ?? '—'} · {t.pages.apartments.floor}: {detail.floor ?? '—'} · {t.common.type}: {detail.type ?? '—'} · {t.pages.apartments.area}:{' '}
            {detail.areaM2} m² · {t.pages.apartments.occupied}: {detail.occupied ? t.common.yes : t.common.no}
          </p>
          {detail.occupied ? (
            <p>
              {t.pages.apartments.currentHousehold}: {detail.currentHeadName ?? '—'} · {t.common.phone}: {detail.currentHouseholdPhoneNumber ?? '—'} ·
              {t.common.email}: {detail.currentHouseholdContactEmail ?? '—'}
            </p>
          ) : (
            <Typography.Text type='secondary'>{t.pages.apartments.noHousehold}</Typography.Text>
          )}

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{t.pages.apartments.activeOwners}</Typography.Title>
          <ResourceTable
            columns={[
              { key: 'name', label: t.common.name },
              { key: 'ownerType', label: t.common.type, render: (r) => ownerTypeLabel(r.ownerType) },
              { key: 'phoneNumber', label: t.common.phone, render: (r) => r.phoneNumber ?? '' },
              { key: 'email', label: t.common.email, render: (r) => r.email ?? '' },
              { key: 'startDate', label: t.pages.apartments.start },
            ]}
            rows={detail.activeOwners}
            extraActions={(row) => (
              <>
                <Button
                  onClick={() => openOwnerAction('edit', row)}
                  htmlType='button'
                  size='small'
                  type='primary'>{t.pages.apartments.editOwnership}</Button>
                <Button
                  onClick={() => openOwnerAction('end', row)}
                  htmlType='button'
                  size='small'
                  danger>{t.pages.apartments.endOwnership}</Button>
                <Button onClick={() => openOwnerAction('replace', row)} htmlType='button' size='small'>{t.pages.apartments.replaceOwnership}</Button>
              </>
            )}
          />
          <Button
            onClick={() => openOwnerAction('add')}
            htmlType='button'
            size='small'
            type='primary'>{t.pages.apartments.addOwnership}</Button>

          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{t.pages.apartments.ownershipHistory}</Typography.Title>
          <ResourceTable
          pagination={false}
            columns={[
              { key: 'name', label: t.common.name },
              { key: 'ownerType', label: t.common.type, render: (r) => ownerTypeLabel(r.ownerType) },
              { key: 'startDate', label: t.pages.apartments.start },
              { key: 'endDate', label: t.pages.apartments.end, render: (r) => r.endDate ?? '' },
              { key: 'effectiveEndDate', label: t.pages.apartments.effectiveEnd, render: (r) => r.effectiveEndDate ?? '' },
              { key: 'endReason', label: t.pages.apartments.endReason, render: (r) => r.endReason ?? '' },
            ]}
            rows={detail.ownershipHistory.content}
          />

          {ownerAction && (
            <Modal
              open
              title={(
                <>
                  {ownerAction.mode === 'add' && t.pages.apartments.addOwnership}
                  {ownerAction.mode === 'edit' && t.pages.apartments.editOwnership}
                  {ownerAction.mode === 'end' && t.pages.apartments.endOwnership}
                  {ownerAction.mode === 'replace' && t.pages.apartments.replaceOwnership}
                </>
              )}
              onCancel={() => setOwnerAction(null)}
              footer={null}
              destroyOnHidden
            >
            <Form name="submitOwnerAction" layout="vertical" onFinish={() => void submitOwnerAction()}>
              {ownerAction.mode !== 'end' && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                  alignItems: 'end'
                }}>
                  <Field label={ownerAction.mode === 'replace' ? t.pages.apartments.newOwnerName : t.pages.apartments.ownerName}>
                    <Input
                      value={ownerAction.name}
                      onChange={(e) => setOwnerAction({ ...ownerAction, name: e.target.value })} required
                    />
                  </Field>
                  <Field label={t.pages.apartments.ownerType}>
                    <AppSelect value={ownerAction.ownerType} onChange={(e) => setOwnerAction({ ...ownerAction, ownerType: e.target.value as OwnerType })}>
                      {OWNER_TYPES.map((ot) => <option key={ot} value={ot}>{ownerTypeLabel(ot)}</option>)}
                    </AppSelect>
                  </Field>
                  <Field label={t.pages.apartments.ownerPhone}>
                    <Input value={ownerAction.phoneNumber} onChange={(e) => setOwnerAction({ ...ownerAction, phoneNumber: e.target.value })} />
                  </Field>
                  <Field label={t.pages.apartments.ownerEmail}>
                    <Input value={ownerAction.email} onChange={(e) => setOwnerAction({ ...ownerAction, email: e.target.value })} />
                  </Field>
                  <Field label={t.pages.apartments.startDate}>
                    <AppDatePicker value={ownerAction.startDate} onChange={(e) => setOwnerAction({ ...ownerAction, startDate: e.target.value })} required />
                  </Field>
                </div>
              )}
              {ownerAction.mode === 'end' && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                  alignItems: 'end'
                }}>
                  <Field label={t.pages.apartments.ownershipEndDate}>
                    <AppDatePicker value={ownerAction.endDate} onChange={(e) => setOwnerAction({ ...ownerAction, endDate: e.target.value })} />
                  </Field>
                </div>
              )}
              {(ownerAction.mode === 'end' || ownerAction.mode === 'replace') && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                  alignItems: 'end'
                }}>
                  <Field label={t.pages.apartments.endReason}>
                    <Input
                      maxLength={500} value={ownerAction.reason}
                      onChange={(e) => setOwnerAction({ ...ownerAction, reason: e.target.value })} required
                    />
                  </Field>
                </div>
              )}
              <div style={{
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                marginBottom: 12,
                flexWrap: 'wrap'
              }}>
                <Button htmlType='submit' type='primary'>
                  {ownerAction.mode === 'add' && t.pages.apartments.createOwnership}
                  {ownerAction.mode === 'edit' && t.pages.apartments.saveOwnership}
                  {ownerAction.mode === 'end' && t.pages.apartments.confirmEndOwnership}
                  {ownerAction.mode === 'replace' && t.pages.apartments.confirmReplaceOwnership}
                </Button>
                <Button onClick={() => setOwnerAction(null)} htmlType='button'>{t.common.cancel}</Button>
              </div>
            </Form>
            </Modal>
          )}
        </Card>
      )}
    </div>
  );
}
