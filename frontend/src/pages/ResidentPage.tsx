import { useCallback, useEffect, useMemo, useState } from 'react';
import { householdService, residentService, type ResidentListParams } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, Resident, ResidentDetail, ResidentRequest } from '../types/domain';
import { GENDERS, RELATIONSHIPS } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import ServerPager from '../components/ServerPager';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { birthYearOf, changeTypeLabel, genderLabel, householdRoleLabel, relationshipLabel, residencyStatusLabel } from '../i18n/labels';
import { Alert, Button, Card, Checkbox, Descriptions, Divider, Drawer, Flex, Form, Input, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const EMPTY_FORM: ResidentRequest = {
  householdId: 0, fullName: '', dateOfBirth: '', gender: 'MALE', idCardNumber: '',
  relationshipWithOwner: 'CHILD', isOwner: false, phoneNumber: '', email: '',
};

export default function ResidentPage() {
  const { t } = useLocale();
  const R = t.pages.residents;
  const householdStatusLabel = (v: string | null | undefined): string =>
    (v === 'ACTIVE' ? R.statusActive : v === 'ENDED' ? R.statusEnded : v ?? '');
  const [items, setItems] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [editingOriginal, setEditingOriginal] = useState<ResidentRequest | null>(null);
  const [editingRow, setEditingRow] = useState<Resident | null>(null);
  const [detail, setDetail] = useState<ResidentDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPage, setDetailPage] = useState(0);
  const [detailSize, setDetailSize] = useState(20);
  const [form, setForm] = useState<ResidentRequest>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ phoneNumber?: string; email?: string; birthYear?: string }>({});

  // UC001: một bộ lọc trạng thái duy nhất (nhóm + giá trị cụ thể gồm Đã chuyển đi/Đã mất).
  const [filters, setFilters] = useState({ apartmentNumber: '', name: '', phone: '', status: 'RESIDING' });
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [appliedFilters, setAppliedFilters] = useState<ResidentListParams>({ scope: 'RESIDING' });
  const [sortState, setSortState] = useState<{ field: string; order: 'asc' | 'desc' } | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const result = await residentService.list(page, pageSize, {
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
    householdService.listAll().then((items) => {
      setHouseholds(Array.isArray(items) ? items : []);
    }).catch(() => undefined);
  }, [reload]);

  function buildParams(next: typeof filters): ResidentListParams | null {
    const phone = next.phone.trim();
    if (phone && (!/^\d+$/.test(phone) || phone.length < 3)) {
      setPhoneError(R.phoneDigits);
      return null;
    }
    setPhoneError(null);
    const base: ResidentListParams = {
      ...(next.apartmentNumber ? { apartmentNumber: next.apartmentNumber } : {}),
      ...(next.name.trim() ? { name: next.name.trim() } : {}),
      ...(phone ? { phone } : {}),
    };
    switch (next.status) {
      case 'ALL': return { ...base, scope: 'ALL' };
      case 'ENDED': return { ...base, scope: 'ENDED' };
      case 'PERMANENT':
      case 'TEMPORARY_RESIDENCE':
      case 'TEMPORARY_ABSENCE':
      case 'DECEASED':
      case 'MOVED_OUT':
        return { ...base, residencyStatus: next.status };
      default: return { ...base, scope: 'RESIDING' };
    }
  }

  // DC-22: tự truy vấn khi điều kiện đổi (debounce), giữ lỗi tại ô điện thoại khi sai định dạng.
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

  const apartmentOptions = useMemo(() => {
    const seen = new Map<string, string>();
    households.forEach((h) => {
      if (h.apartmentNumber) seen.set(h.apartmentNumber, h.apartmentNumber);
    });
    items.forEach((r) => {
      if (r.apartmentNumber) seen.set(r.apartmentNumber, r.apartmentNumber);
    });
    return [...seen.values()];
  }, [households, items]);

  function householdOptionLabel(h: Household): string {
    return [h.householdCode, h.apartmentNumber, h.headName ?? h.ownerName, h.status ? householdStatusLabel(h.status) : '']
      .filter(Boolean)
      .join(' · ');
  }

  function validatePersonal(values: ResidentRequest): boolean {
    const errors: typeof fieldErrors = {};
    if (values.phoneNumber && !/^\d{9,11}$/.test(values.phoneNumber.trim())) errors.phoneNumber = R.phoneInvalid;
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = R.emailInvalid;
    const year = values.dateOfBirth;
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > new Date().getFullYear()) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(year)) errors.birthYear = R.birthYearInvalid;
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function save() {
    setError(null);
    setNotice(null);
    setConflict(null);
    if (!validatePersonal(form)) return;
    try {
      if (editingId === null) {
        const payload: ResidentRequest = {
          ...form,
          householdId: Number(form.householdId),
          idCardNumber: form.idCardNumber ? form.idCardNumber : undefined,
          phoneNumber: form.phoneNumber ? form.phoneNumber : undefined,
          email: form.email ? form.email : undefined,
        };
        await residentService.create(payload);
      } else {
        // UC003: chỉ sửa thông tin cá nhân; hộ/quan hệ/vai trò gửi lại nguyên giá trị cũ của hồ sơ.
        const original = editingOriginal ?? form;
        const unchanged = form.fullName.trim() === original.fullName.trim()
          && birthYearOf(form.dateOfBirth) === birthYearOf(original.dateOfBirth)
          && form.gender === original.gender
          && (form.phoneNumber ?? '') === (original.phoneNumber ?? '')
          && (form.email ?? '').trim().toLowerCase() === (original.email ?? '').trim().toLowerCase();
        if (unchanged) {
          setNotice(R.noChanges);
          return;
        }
        const payload: ResidentRequest = {
          ...original,
          fullName: form.fullName,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          phoneNumber: form.phoneNumber ? form.phoneNumber : undefined,
          email: form.email ? form.email : undefined,
          version: editingVersion,
        };
        await residentService.update(editingId, payload);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setEditingOriginal(null);
      setEditingRow(null);
      setFormOpen(false);
      await reload();
    } catch (err) {
      const message = errorMessage(err);
      if (editingId !== null && /version|changed|concurrent/i.test(message)) {
        setConflict(message);
      } else {
        setError(message);
      }
    }
  }

  async function reloadEditing() {
    if (editingId === null) return;
    try {
      const fresh = await residentService.getById(editingId);
      openEdit(fresh);
      setConflict(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setEditingOriginal(null);
    setEditingRow(null);
    setFieldErrors({});
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setEditingOriginal(null);
    setEditingRow(null);
    setFormOpen(false);
  }

  function openEdit(row: Resident) {
    setEditingId(row.id);
    setEditingVersion(row.version);
    setEditingRow(row);
    const values: ResidentRequest = {
      householdId: row.householdId, fullName: row.fullName, dateOfBirth: row.dateOfBirth,
      gender: row.gender, idCardNumber: row.idCardNumber ?? '',
      phoneNumber: row.phoneNumber ?? '', email: row.email ?? '',
      relationshipWithOwner: row.relationshipWithOwner, isOwner: row.isOwner,
    };
    setEditingOriginal(values);
    setForm(values);
    setFieldErrors({});
    setNotice(null);
    setConflict(null);
    setFormOpen(true);
  }

  async function loadDetail(id: number, nextPage = detailPage, nextSize = detailSize) {
    setError(null);
    try {
      setDetail(await residentService.getDetail(id, nextPage, nextSize));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDetail(row: Resident) {
    setDetailPage(0);
    await loadDetail(row.id, 0, detailSize);
  }

  const filtersDirty = filters.apartmentNumber !== '' || filters.name.trim() !== '' || filters.phone.trim() !== '' || filters.status !== 'RESIDING';
  const emptyText = total === 0
    ? (filtersDirty ? R.emptyNoMatch : R.emptyNone)
    : undefined;

  return (
    <div>
      <PageHeader
        title={t.menu.residents}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {R.newResident}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 160 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{R.apartmentNumber}</Typography.Text>
            <AppSelect aria-label={R.apartmentNumber} placeholder={R.apartmentNumber} value={filters.apartmentNumber || undefined} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })}>
              {apartmentOptions.map((apt) => <option key={apt} value={apt}>{apt}</option>)}
            </AppSelect>
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{R.fullName}</Typography.Text>
            <Input aria-label={R.fullName} placeholder={R.fullName} value={filters.name} onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{R.phoneDigits}</Typography.Text>
            <Input
              aria-label={R.phoneDigits}
              placeholder={R.phoneDigits}
              value={filters.phone}
              status={phoneError ? 'error' : undefined}
              onChange={(e) => setFilters({ ...filters, phone: e.target.value })}
            />
            {phoneError && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{phoneError}</Typography.Text>}
          </div>
          <div style={{ minWidth: 200 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{R.residencyStatus}</Typography.Text>
            <AppSelect aria-label={R.residencyStatus} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="RESIDING">{R.residing}</option>
              <option value="ALL">{t.common.all}</option>
              <option value="ENDED">{R.endedResidency}</option>
              <option value="PERMANENT">{R.permanent}</option>
              <option value="TEMPORARY_RESIDENCE">{R.temporaryResidence}</option>
              <option value="TEMPORARY_ABSENCE">{R.temporaryAbsence}</option>
              <option value="MOVED_OUT">{R.movedOut}</option>
              <option value="DECEASED">{R.deceased}</option>
            </AppSelect>
          </div>
          <Button
            onClick={() => {
              setFilters({ apartmentNumber: '', name: '', phone: '', status: 'RESIDING' });
              setAppliedFilters({ scope: 'RESIDING' });
              setPhoneError(null);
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
            { key: 'fullName', label: t.common.name, sortable: true },
            { key: 'dateOfBirth', label: R.dateOfBirth, sortable: true, render: (r) => birthYearOf(r.dateOfBirth) },
            { key: 'gender', label: R.gender, render: (r) => genderLabel(t, r.gender) },
            { key: 'phoneNumber', label: t.common.phone, sortable: true, render: (r) => r.phoneNumber ?? '' },
            { key: 'email', label: t.common.email, render: (r) => r.email ?? '' },
            { key: 'apartmentNumber', label: t.common.apartment, sortable: true, render: (r) => r.apartmentNumber ?? '' },
            {
              key: 'householdRole', label: R.householdRole,
              render: (r) => (r.residencyStatus === 'ENDED' ? '' : householdRoleLabel(t, r.householdRole, r.isOwner)),
            },
            {
              key: 'residencyStatus', label: R.residencyStatus,
              render: (r) => `${residencyStatusLabel(t, r.residencyStatus)}${r.expectedEndDate ? ` · ${R.expectedEnd}: ${r.expectedEndDate}` : ''}`,
            },
          ]}
          rows={items}
          onEdit={openEdit}
          extraActions={(row) => (
            <Button onClick={() => void onDetail(row)} htmlType="button" size="small">{R.details}</Button>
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
        title={editingId === null ? R.addTitle : R.editTitle}
        placement="right"
        size={640}
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" onClick={() => void save()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        {notice && <Alert type="info" showIcon style={{ marginBottom: 14 }} title={notice} />}
        {conflict && (
          <Alert
            type="warning" showIcon style={{ marginBottom: 14 }} title={conflict}
            action={<Button size="small" onClick={() => void reloadEditing()}>{t.common.search}</Button>}
          />
        )}
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {editingId === null && (
            <>
              <Divider>{t.common.household}</Divider>
              <Field label={t.common.household}>
                <AppSelect value={form.householdId || undefined} placeholder={R.selectHousehold} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
                  {households.map((h) => <option key={h.id} value={h.id}>{householdOptionLabel(h)}</option>)}
                </AppSelect>
              </Field>
            </>
          )}
          <Divider>{t.common.resident}</Divider>
          <Field label={R.fullName}>
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          </Field>
          <Field label={R.dateOfBirth} error={fieldErrors.birthYear}>
            <Input
              type="number" min="1900" max={String(new Date().getFullYear())}
              value={/^\d{4}-\d{2}-\d{2}$/.test(form.dateOfBirth) ? form.dateOfBirth.slice(0, 4) : form.dateOfBirth}
              onChange={(e) => {
                const y = e.target.value;
                setForm({ ...form, dateOfBirth: /^\d{4}$/.test(y) ? `${y}-01-01` : y });
              }}
              required
            />
          </Field>
          <Field label={R.gender}>
            <AppSelect value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as ResidentRequest['gender'] })}>
              {GENDERS.map((g) => <option key={g} value={g}>{genderLabel(t, g)}</option>)}
            </AppSelect>
          </Field>
          {editingId !== null && editingRow && (
            <Typography.Text type="secondary">
              {R.residencyStatus}: {residencyStatusLabel(t, editingRow.residencyStatus) || '—'}
              {editingRow.expectedEndDate ? ` · ${R.expectedEnd}: ${editingRow.expectedEndDate}` : ''}
              {' · '}{t.common.household}: {households.find((h) => h.id === editingRow.householdId)?.householdCode ?? editingRow.householdCode ?? '—'}
            </Typography.Text>
          )}
          <Divider>{R.contact}</Divider>
          {editingId === null && (
            <Field label={R.idCardNumber}>
              <Input value={form.idCardNumber} onChange={(e) => setForm({ ...form, idCardNumber: e.target.value })} />
            </Field>
          )}
          <Field label={R.phoneNumber} error={fieldErrors.phoneNumber}>
            <Input value={form.phoneNumber ?? ''} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          </Field>
          <Field label={t.common.email} error={fieldErrors.email}>
            <Input type="email" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          {editingId === null && (
            <>
              <Divider>{R.relationship}</Divider>
              <Field label={R.relationshipWithOwner}>
                <AppSelect value={form.relationshipWithOwner} onChange={(e) => setForm({ ...form, relationshipWithOwner: e.target.value as ResidentRequest['relationshipWithOwner'] })}>
                  {RELATIONSHIPS.map((r) => <option key={r} value={r}>{relationshipLabel(t, r)}</option>)}
                </AppSelect>
              </Field>
              <Checkbox
                checked={form.isOwner}
                onChange={(e) => setForm({ ...form, isOwner: e.target.checked })}
              >
                {R.householdOwner}
              </Checkbox>
            </>
          )}
        </Form>
      </Drawer>

      <Drawer
        title={detail ? R.detailTitle.replace('{name}', detail.resident.fullName) : ''}
        placement="right"
        size={800}
        open={detailOpen && detail !== null}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {detail && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.name}>{detail.resident.fullName}</Descriptions.Item>
              <Descriptions.Item label={R.dateOfBirth}>{birthYearOf(detail.resident.dateOfBirth)}</Descriptions.Item>
              <Descriptions.Item label={R.gender}>{genderLabel(t, detail.resident.gender)}</Descriptions.Item>
              <Descriptions.Item label={t.common.phone}>{detail.resident.phoneNumber ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={t.common.email}>{detail.resident.email ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={R.residencyStatus}>
                {residencyStatusLabel(t, detail.resident.residencyStatus) || '—'}
                {detail.resident.expectedEndDate ? ` · ${R.expectedEnd}: ${detail.resident.expectedEndDate}` : ''}
              </Descriptions.Item>
              <Descriptions.Item label={detail.householdIsCurrent ? R.currentHousehold : R.lastHousehold}>
                {detail.householdCode ?? '—'} ({detail.apartmentNumber ?? '—'})
              </Descriptions.Item>
              <Descriptions.Item label={R.householdStatus}>{householdStatusLabel(detail.householdStatus) || '—'}</Descriptions.Item>
              <Descriptions.Item label={R.head}>{detail.headName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={R.role}>{householdRoleLabel(t, detail.householdRole, detail.resident.isOwner) || '—'}</Descriptions.Item>
            </Descriptions>
            <Typography.Title level={3} style={{ marginTop: 0 }}>{R.populationHistory}</Typography.Title>
            <ResourceTable
              pagination={false}
              columns={[
                { key: 'changeType', label: t.common.type, render: (r) => changeTypeLabel(t, r.changeType) },
                { key: 'apartmentNumber', label: R.historyApartment, render: (r) => r.apartmentNumber ?? '' },
                { key: 'startDate', label: R.start },
                { key: 'endDate', label: R.end, render: (r) => r.endDate ?? '' },
                { key: 'expectedEndDate', label: R.expectedEnd, render: (r) => r.expectedEndDate ?? '' },
                { key: 'createdBy', label: R.recordedBy, render: (r) => r.createdBy ?? '' },
                { key: 'reason', label: R.reason, render: (r) => r.reason ?? '' },
              ]}
              rows={detail.history.content}
            />
            <ServerPager
              page={detailPage}
              pageSize={detailSize}
              total={detail.history.totalElements}
              onChange={(nextPage, nextSize) => {
                setDetailPage(nextPage);
                setDetailSize(nextSize);
                void loadDetail(detail.resident.id, nextPage, nextSize);
              }}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
