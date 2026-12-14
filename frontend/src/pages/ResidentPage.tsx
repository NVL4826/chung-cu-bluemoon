import { useCallback, useEffect, useState } from 'react';
import { householdService, residentService, type ResidentListParams } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, Resident, ResidentDetail, ResidentRequest } from '../types/domain';
import { GENDERS, RELATIONSHIPS } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Flex, Form, Input, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const EMPTY_FORM: ResidentRequest = {
  householdId: 0, fullName: '', dateOfBirth: '', gender: 'MALE', idCardNumber: '',
  relationshipWithOwner: 'CHILD', isOwner: false, phoneNumber: '', email: '',
};

export default function ResidentPage() {
  const { t } = useLocale();
  const genderLabel = (g: string): string => (g === 'MALE' ? t.common.male : g === 'FEMALE' ? t.common.female : g === 'OTHER' ? t.common.other : g);
  const residencyStatusLabel = (v: string | null | undefined): string => {
    switch (v) {
      case 'PERMANENT': return t.pages.residents.permanent;
      case 'TEMPORARY_RESIDENCE': return t.pages.residents.temporaryResidence;
      case 'TEMPORARY_ABSENCE': return t.pages.residents.temporaryAbsence;
      case 'DECEASED': return t.pages.residents.deceased;
      case 'ENDED': return t.pages.residents.ended;
      default: return v ?? '';
    }
  };
  const relationshipLabel = (v: string): string => {
    const map: Record<string, string> = {
      OWNER: t.pages.residents.relOwner, SPOUSE: t.pages.residents.relSpouse, CHILD: t.pages.residents.relChild,
      PARENT: t.pages.residents.relParent, SIBLING: t.pages.residents.relSibling,
      GRANDPARENT: t.pages.residents.relGrandparent, GRANDCHILD: t.pages.residents.relGrandchild,
      RELATIVE: t.pages.residents.relRelative, OTHER: t.common.other,
    };
    return map[v] ?? v;
  };
  const householdStatusLabel = (v: string | null | undefined): string =>
    (v === 'ACTIVE' ? t.pages.residents.statusActive : v === 'ENDED' ? t.pages.residents.statusEnded : v ?? '');
  const [items, setItems] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<ResidentDetail | null>(null);
  const [form, setForm] = useState<ResidentRequest>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);

  const [filters, setFilters] = useState({
    apartmentNumber: '', name: '', phone: '', scope: 'RESIDING', residencyStatus: '',
  });
  const [appliedFilters, setAppliedFilters] = useState<ResidentListParams>({ scope: 'RESIDING' });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await residentService.list(page, 20, appliedFilters);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, appliedFilters]);

  useEffect(() => {
    void reload();
    householdService.listAll().then((items) => {
      setHouseholds(items);
      if (items[0]) {
        setForm((current) => (current.householdId === 0 ? { ...current, householdId: items[0].id } : current));
      }
    }).catch(() => undefined);
  }, [reload]);

  function applyFilters() {
    setPage(0);
    setAppliedFilters({
      ...(filters.apartmentNumber.trim() ? { apartmentNumber: filters.apartmentNumber.trim() } : {}),
      ...(filters.name.trim() ? { name: filters.name.trim() } : {}),
      ...(filters.phone.trim() ? { phone: filters.phone.trim() } : {}),
      scope: filters.scope as ResidentListParams['scope'],
      ...(filters.residencyStatus ? { residencyStatus: filters.residencyStatus } : {}),
    });
  }

  async function save() {
    setError(null);
    try {
      const payload: ResidentRequest = {
        ...form,
        householdId: Number(form.householdId),
        idCardNumber: form.idCardNumber ? form.idCardNumber : undefined,
        phoneNumber: form.phoneNumber ? form.phoneNumber : undefined,
        email: form.email ? form.email : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await residentService.create(payload);
      } else {
        await residentService.update(editingId, payload);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm((current) => ({ ...EMPTY_FORM, householdId: current.householdId }));
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setFormOpen(false);
  }

  async function onDetail(row: Resident) {
    setError(null);
    try {
      setDetail(await residentService.getDetail(row.id, 0, 20));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.residents}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.residents.newResident}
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
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <Input aria-label={t.pages.residents.apartmentNumber} placeholder={t.pages.residents.apartmentNumber} value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          <Input aria-label={t.pages.residents.fullName} placeholder={t.pages.residents.fullName} value={filters.name} onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
          <Input aria-label={t.pages.residents.phoneDigits} placeholder={t.pages.residents.phoneDigits} value={filters.phone} onChange={(e) => setFilters({ ...filters, phone: e.target.value })} />
          <AppSelect aria-label={t.pages.residents.residencyScope} value={filters.scope} onChange={(e) => setFilters({ ...filters, scope: e.target.value })}>
            <option value="RESIDING">{t.pages.residents.residing}</option>
            <option value="ENDED">{t.pages.residents.ended}</option>
            <option value="ALL">{t.common.all}</option>
          </AppSelect>
          <AppSelect aria-label={t.pages.residents.residencyStatus} value={filters.residencyStatus} onChange={(e) => setFilters({ ...filters, residencyStatus: e.target.value })}>
            <option value="">{t.pages.residents.allResidencyStatuses}</option>
            <option value="PERMANENT">{t.pages.residents.permanent}</option>
            <option value="TEMPORARY_RESIDENCE">{t.pages.residents.temporaryResidence}</option>
            <option value="TEMPORARY_ABSENCE">{t.pages.residents.temporaryAbsence}</option>
            <option value="ENDED">{t.pages.residents.ended}</option>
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
            { key: 'fullName', label: t.common.name },
            { key: 'apartmentNumber', label: t.common.apartment, render: (r) => r.apartmentNumber ?? '' },
            { key: 'householdCode', label: t.common.household },
            { key: 'dateOfBirth', label: t.pages.residents.dateOfBirth },
            { key: 'gender', label: t.pages.residents.gender, render: (r) => genderLabel(r.gender) },
            { key: 'phoneNumber', label: t.common.phone, render: (r) => r.phoneNumber ?? '' },
            { key: 'idCardNumber', label: t.pages.residents.idCard },
            { key: 'relationshipWithOwner', label: t.pages.residents.relationship, render: (r) => relationshipLabel(r.relationshipWithOwner) },
            { key: 'householdRole', label: t.pages.residents.householdRole, render: (r) => r.householdRole ?? '' },
            { key: 'residencyStatus', label: t.pages.residents.residencyStatus, render: (r) => residencyStatusLabel(r.residencyStatus) },
            { key: 'expectedEndDate', label: t.pages.residents.expectedEnd, render: (r) => r.expectedEndDate ?? '' },
            { key: 'isOwner', label: t.pages.residents.owner, render: (r) => (r.isOwner ? t.common.yes : t.common.no) },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setEditingVersion(row.version);
            setForm({
              householdId: row.householdId, fullName: row.fullName, dateOfBirth: row.dateOfBirth,
              gender: row.gender, idCardNumber: row.idCardNumber ?? '',
              phoneNumber: row.phoneNumber ?? '', email: row.email ?? '',
              relationshipWithOwner: row.relationshipWithOwner, isOwner: row.isOwner,
            });
            setFormOpen(true);
          }}
          onDelete={async (row) => {
            if (!window.confirm(`Delete resident ${row.fullName}?`)) return;
            try {
              await residentService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => (
            <Button onClick={() => void onDetail(row)} htmlType='button' size='small'>{t.pages.residents.details}</Button>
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
          <span>{t.pages.residents.pageOf.replace('{page}', String(page + 1)).replace('{total}', String(total))}</span>
          <Button disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)} htmlType='button' size='small'>{t.common.next}</Button>
        </div>
      </Card>

      <Drawer
        title={editingId === null ? t.pages.residents.addTitle : t.pages.residents.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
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
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Divider>{t.common.household}</Divider>
          <Field label={t.common.household}>
            <AppSelect value={form.householdId || undefined} placeholder={t.pages.residents.selectHousehold} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Divider>{t.common.resident}</Divider>
          <Field label={t.pages.residents.fullName}>
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          </Field>
          <Field label={t.pages.residents.dateOfBirth}>
            <AppDatePicker value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required />
          </Field>
          <Field label={t.pages.residents.gender}>
            <AppSelect value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as ResidentRequest['gender'] })}>
              {GENDERS.map((g) => <option key={g} value={g}>{genderLabel(g)}</option>)}
            </AppSelect>
          </Field>
          <Divider>{t.pages.residents.contact}</Divider>
          <Field label={t.pages.residents.idCardNumber}>
            <Input value={form.idCardNumber} onChange={(e) => setForm({ ...form, idCardNumber: e.target.value })} />
          </Field>
          <Field label={t.pages.residents.phoneNumber}>
            <Input value={form.phoneNumber ?? ''} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          </Field>
          <Field label={t.common.email}>
            <Input value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Divider>{t.pages.residents.relationship}</Divider>
          <Field label={t.pages.residents.relationshipWithOwner}>
            <AppSelect value={form.relationshipWithOwner} onChange={(e) => setForm({ ...form, relationshipWithOwner: e.target.value as ResidentRequest['relationshipWithOwner'] })}>
              {RELATIONSHIPS.map((r) => <option key={r} value={r}>{relationshipLabel(r)}</option>)}
            </AppSelect>
          </Field>
          <Checkbox
            checked={form.isOwner}
            onChange={(e) => setForm({ ...form, isOwner: e.target.checked })}>{t.pages.residents.householdOwner}
                      </Checkbox>
        </Form>
      </Drawer>

      {detail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.residents.detailTitle.replace('{name}', detail.resident.fullName)}</Typography.Title>
          <p>
            {t.common.household}: {detail.householdCode ?? '—'} ({detail.apartmentNumber ?? '—'}) · {t.pages.residents.householdStatus}:{' '}
            {householdStatusLabel(detail.householdStatus) || '—'} · {detail.householdIsCurrent ? t.pages.residents.currentHousehold : t.pages.residents.lastHousehold} ·
            {t.pages.residents.head}: {detail.headName ?? '—'} · {t.pages.residents.role}: {detail.householdRole ?? '—'} · {t.pages.residents.residencyStatus}:{' '}
            {residencyStatusLabel(detail.resident.residencyStatus) || '—'}
            {detail.resident.expectedEndDate ? ` · ${t.pages.residents.expectedEnd}: ${detail.resident.expectedEndDate}` : ''}
          </p>
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>{t.pages.residents.populationHistory}</Typography.Title>
          <ResourceTable
          pagination={false}
            columns={[
              { key: 'changeType', label: t.common.type },
              { key: 'startDate', label: t.pages.residents.start },
              { key: 'endDate', label: t.pages.residents.end, render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
              { key: 'reason', label: t.pages.residents.reason, render: (r) => r.reason ?? '' },
            ]}
            rows={detail.history.content}
          />
        </Card>
      )}
    </div>
  );
}
