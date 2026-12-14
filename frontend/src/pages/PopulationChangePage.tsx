import { useCallback, useEffect, useMemo, useState } from 'react';
import { populationChangeService, type PopulationChangeRequest } from '../services/populationChange.service';
import { householdService, residentService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Gender, Household, PopulationChange, Resident } from '../types/domain';
import { CHANGE_TYPES, GENDERS } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { birthYearOf, changeTypeLabel, genderLabel, householdRoleLabel, isAdultAt, residencyStatusLabel, todayIso } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Flex, Form, Input, Modal, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const HEAD_DEPARTURE_TYPES = ['MOVE_OUT', 'DEATH'];
const NEW_PROFILE_TYPES = ['MOVE_IN', 'TEMPORARY_RESIDENCE', 'BIRTH'];

interface ChangeFormState {
  householdId: number;
  residentId: number;
  source: 'existing' | 'new';
  newFullName: string;
  newBirthYear: string;
  newGender: Gender;
  newPhoneNumber: string;
  newEmail: string;
  changeType: PopulationChangeRequest['changeType'];
  startDate: string;
  endDate: string;
  reason: string;
  destinationAddress: string;
  sourceAddress: string;
}

const EMPTY_FORM: ChangeFormState = {
  householdId: 0, residentId: 0, source: 'existing',
  newFullName: '', newBirthYear: '', newGender: 'MALE', newPhoneNumber: '', newEmail: '',
  changeType: 'MOVE_IN', startDate: todayIso(), endDate: '', reason: '',
  destinationAddress: '', sourceAddress: '',
};

function parseIsoDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function PopulationChangePage() {
  const { t } = useLocale();
  const P = t.pages.populationChanges;
  const [items, setItems] = useState<PopulationChange[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [filterResidentId, setFilterResidentId] = useState(0);
  const [filterHouseholdId, setFilterHouseholdId] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PopulationChange | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [extendTarget, setExtendTarget] = useState<PopulationChange | null>(null);
  const [extendEndDate, setExtendEndDate] = useState('');
  const [extendError, setExtendError] = useState<string | null>(null);
  const [form, setForm] = useState<ChangeFormState>(EMPTY_FORM);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [headSuccessor, setHeadSuccessor] = useState({ newHeadResidentId: 0, endHousehold: false });
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [dupCandidates, setDupCandidates] = useState<Resident[]>([]);
  const [dupOpen, setDupOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const activeHouseholds = useMemo(
    () => households.filter((h) => h.status !== 'ENDED'),
    [households],
  );
  const selectedHousehold = households.find((h) => h.id === form.householdId);
  const selectedResident = residents.find((r) => r.id === form.residentId);
  const isNewProfile = form.source === 'new' || form.changeType === 'BIRTH';
  const needsHeadDecision = Boolean(
    !isNewProfile && selectedResident?.isOwner && HEAD_DEPARTURE_TYPES.includes(form.changeType),
  );
  const headCandidates = residents.filter(
    (r) => r.householdId === form.householdId
      && r.id !== selectedResident?.id
      && r.residencyStatus !== 'ENDED'
      && r.residencyStatus !== 'TEMPORARY_RESIDENCE'
      && isAdultAt(r.dateOfBirth),
  );

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [changes, residentsAll, householdsAll] = await Promise.all([
        populationChangeService.listAll(),
        residentService.listAll(),
        householdService.listAll(),
      ]);
      setItems(Array.isArray(changes) ? changes : []);
      setResidents(Array.isArray(residentsAll) ? residentsAll : []);
      setHouseholds(Array.isArray(householdsAll) ? householdsAll : []);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function applyResidentFilter(id: number) {
    setFilterResidentId(id);
    setFilterHouseholdId(0);
    setError(null);
    try {
      setItems(id ? await populationChangeService.listByResident(id) : await populationChangeService.listAll());
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function applyHouseholdFilter(id: number) {
    setFilterHouseholdId(id);
    setFilterResidentId(0);
    setError(null);
    try {
      setItems(id ? await populationChangeService.listByHousehold(id) : await populationChangeService.listAll());
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function clearFilters() {
    setFilterResidentId(0);
    setFilterHouseholdId(0);
    setError(null);
    try {
      setItems(await populationChangeService.listAll());
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function residentSelectable(r: Resident): boolean {
    const residing = r.residencyStatus !== 'ENDED';
    if (residing) return r.householdId === form.householdId;
    return form.changeType === 'MOVE_IN' || form.changeType === 'TEMPORARY_RESIDENCE';
  }

  function residentOptionLabel(r: Resident): string {
    return [
      r.fullName,
      r.apartmentNumber ?? '',
      residencyStatusLabel(t, r.residencyStatus),
      r.isOwner ? t.pages.households.currentHeadMark.trim() : '',
    ].filter(Boolean).join(' · ');
  }

  function householdOptionLabel(h: Household): string {
    return [h.householdCode, h.apartmentNumber ?? '', h.headName ?? h.ownerName ?? '']
      .filter(Boolean)
      .join(' · ');
  }

  async function doSave() {
    const payload: PopulationChangeRequest = {
      householdId: form.householdId || undefined,
      residentId: isNewProfile ? undefined : Number(form.residentId),
      changeType: form.changeType,
      startDate: form.startDate,
      endDate: (form.changeType === 'TEMPORARY_RESIDENCE' || form.changeType === 'TEMPORARY_ABSENCE') && form.endDate
        ? form.endDate : undefined,
      reason: form.reason.trim(),
      destinationAddress: form.changeType === 'MOVE_OUT' && form.destinationAddress.trim()
        ? form.destinationAddress.trim() : undefined,
      sourceAddress: (form.changeType === 'MOVE_IN' || form.changeType === 'TEMPORARY_RESIDENCE') && form.sourceAddress.trim()
        ? form.sourceAddress.trim() : undefined,
      version: !isNewProfile ? selectedResident?.version : undefined,
      newHeadResidentId: needsHeadDecision && headSuccessor.newHeadResidentId
        ? headSuccessor.newHeadResidentId : undefined,
      endHousehold: needsHeadDecision && headSuccessor.endHousehold ? true : undefined,
      newResidentFullName: isNewProfile ? form.newFullName.trim() : undefined,
      newResidentDateOfBirth: isNewProfile
        ? (form.changeType === 'BIRTH' ? form.startDate : `${form.newBirthYear}-01-01`)
        : undefined,
      newResidentGender: isNewProfile ? form.newGender : undefined,
      newResidentPhoneNumber: isNewProfile && form.newPhoneNumber.trim() ? form.newPhoneNumber.trim() : undefined,
      newResidentEmail: isNewProfile && form.newEmail.trim() ? form.newEmail.trim() : undefined,
    };
    const created = await populationChangeService.create(payload);
    const household = households.find((h) => h.id === form.householdId);
    setSuccess(P.recordedSummary
      .replace('{type}', changeTypeLabel(t, created.changeType ?? form.changeType))
      .replace('{name}', created.residentName ?? (isNewProfile ? form.newFullName : selectedResident?.fullName ?? ''))
      .replace('{household}', created.householdCode ?? household?.householdCode ?? '')
      .replace('{apartment}', created.apartmentNumber ?? household?.apartmentNumber ?? '—')
      .replace('{date}', created.startDate ?? form.startDate));
    setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
    setConfirmEndOpen(false);
    setFormOpen(false);
    await reload();
  }

  async function save(bypassDuplicateCheck = false) {
    setError(null);
    setSuccess(null);
    setReasonError(null);
    if (!form.householdId) {
      setError(P.selectHousehold);
      return;
    }
    if (!isNewProfile && !form.residentId) {
      setError(P.selectResident);
      return;
    }
    if (isNewProfile) {
      if (!form.newFullName.trim()) {
        setError(P.newFullName);
        return;
      }
      if (form.changeType !== 'BIRTH') {
        const year = Number(form.newBirthYear);
        if (!/^\d{4}$/.test(form.newBirthYear) || year < 1900 || year > new Date().getFullYear()) {
          setError(t.pages.residents.birthYearInvalid);
          return;
        }
      }
    }
    if (!form.reason.trim()) {
      setReasonError(P.reasonRequired);
      return;
    }
    if (needsHeadDecision && !headSuccessor.newHeadResidentId && !headSuccessor.endHousehold) {
      setError(P.chooseNewHeadError);
      return;
    }
    try {
      if (isNewProfile && !bypassDuplicateCheck && typeof residentService.search === 'function') {
        let candidates: Resident[] = [];
        try {
          candidates = await residentService.search(form.newFullName.trim());
        } catch {
          candidates = [];
        }
        const dup = (Array.isArray(candidates) ? candidates : []).filter((c) =>
          (form.changeType === 'BIRTH'
            ? birthYearOf(c.dateOfBirth) === (form.startDate ?? '').slice(0, 4)
            : birthYearOf(c.dateOfBirth) === form.newBirthYear)
          && c.fullName.trim().toLowerCase() === form.newFullName.trim().toLowerCase());
        if (dup.length > 0) {
          setDupCandidates(dup);
          setDupOpen(true);
          return;
        }
      }
      if (needsHeadDecision && headSuccessor.endHousehold) {
        setConfirmEndOpen(true);
        return;
      }
      await doSave();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setForm({ ...EMPTY_FORM, startDate: todayIso() });
    setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
    setReasonError(null);
    setFormOpen(true);
  }

  function closeForm() {
    setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
    setFormOpen(false);
  }

  function canExtend(row: PopulationChange): boolean {
    if (row.changeType !== 'TEMPORARY_RESIDENCE') return false;
    const end = parseIsoDay(row.expectedEndDate ?? row.endDate);
    if (!end) return false;
    const today = parseIsoDay(todayIso());
    if (!today) return false;
    const windowStart = new Date(end);
    windowStart.setDate(windowStart.getDate() - 15);
    return today >= windowStart && today <= end;
  }

  async function onExtend() {
    if (!extendTarget) return;
    setError(null);
    setExtendError(null);
    setSuccess(null);
    const currentEnd = parseIsoDay(extendTarget.expectedEndDate ?? extendTarget.endDate);
    const newEnd = parseIsoDay(extendEndDate);
    if (!currentEnd || !newEnd || newEnd <= currentEnd) {
      setExtendError(P.extendInvalid);
      return;
    }
    const maxEnd = new Date(currentEnd);
    maxEnd.setFullYear(maxEnd.getFullYear() + 2);
    if (newEnd > maxEnd) {
      setExtendError(P.extendInvalid);
      return;
    }
    try {
      const resident = residents.find((r) => r.id === extendTarget.residentId);
      await populationChangeService.extendTemporaryResidence({
        residentId: extendTarget.residentId,
        householdId: extendTarget.householdId,
        newEndDate: extendEndDate,
        version: resident?.version,
      });
      setSuccess(P.extendedSummary.replace('{date}', extendEndDate));
      setExtendTarget(null);
      setExtendEndDate('');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onView(row: PopulationChange) {
    setError(null);
    try {
      setSelectedDetail(await populationChangeService.getById(row.id));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const householdMembers = residents.filter((r) => r.householdId === form.householdId && r.residencyStatus !== 'ENDED');
  const filtersActive = filterResidentId !== 0 || filterHouseholdId !== 0;

  return (
    <div>
      <PageHeader
        title={t.menu.populationChanges}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {P.newChange}
          </Button>
        }
      />
      {error && !formOpen && !extendTarget && !confirmEndOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <Field label={P.filterByResident}>
            <AppSelect value={filterResidentId} onChange={(e) => void applyResidentFilter(Number(e.target.value))}>
              <option value={0}>{P.allResidents}</option>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label={P.filterByHousehold}>
            <AppSelect value={filterHouseholdId} onChange={(e) => void applyHouseholdFilter(Number(e.target.value))}>
              <option value={0}>{P.allHouseholds}</option>
              {households.map((h) => <option key={h.id} value={h.id}>{householdOptionLabel(h)}</option>)}
            </AppSelect>
          </Field>
          {filtersActive && (
            <>
              <Button onClick={() => void clearFilters()} htmlType="button">{t.common.clear}</Button>
              <Typography.Text type="secondary">{P.filtersExclusive}</Typography.Text>
            </>
          )}
        </Flex>
        <ResourceTable
          columns={[
            { key: 'residentName', label: t.common.resident },
            { key: 'householdCode', label: t.common.household },
            { key: 'changeType', label: t.common.type, render: (r) => changeTypeLabel(t, r.changeType) },
            { key: 'startDate', label: P.start },
            { key: 'endDate', label: P.expectedEnd, render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
            { key: 'createdBy', label: P.recordedBy, render: (r) => r.createdBy ?? '' },
          ]}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType="button" size="small">{t.common.view}</Button>
              {canExtend(row) && (
                <Button
                  onClick={() => { setExtendTarget(row); setExtendEndDate(''); setExtendError(null); }}
                  htmlType="button"
                  size="small"
                  type="primary"
                >
                  {P.extendStay}
                </Button>
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={P.newRequestTitle}
        placement="right"
        size={720}
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" onClick={() => void save()}>{P.submitRequest}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Divider>{P.householdContext}</Divider>
          <Field label={t.common.household}>
            <AppSelect
              value={form.householdId || undefined}
              placeholder={P.selectHousehold}
              onChange={(e) => setForm({ ...form, householdId: Number(e.target.value), residentId: 0 })}
              required
            >
              {activeHouseholds.map((h) => <option key={h.id} value={h.id}>{householdOptionLabel(h)}</option>)}
            </AppSelect>
          </Field>
          {selectedHousehold && (
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t.common.household}>{householdOptionLabel(selectedHousehold)}</Descriptions.Item>
              <Descriptions.Item label={t.pages.households.head}>{selectedHousehold.headName ?? selectedHousehold.ownerName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={t.common.residents}>
                {householdMembers.map((r) => `${r.fullName} (${residencyStatusLabel(t, r.residencyStatus)}${r.isOwner ? ` · ${householdRoleLabel(t, r.householdRole, r.isOwner)}` : ''})`).join(', ') || '—'}
              </Descriptions.Item>
            </Descriptions>
          )}
          <Divider>{P.changeDivider}</Divider>
          <Field label={t.common.type}>
            <AppSelect
              value={form.changeType}
              onChange={(e) => {
                const changeType = e.target.value as PopulationChangeRequest['changeType'];
                setForm({
                  ...form,
                  changeType,
                  source: changeType === 'BIRTH' ? 'new' : form.source,
                  endDate: changeType === 'TEMPORARY_RESIDENCE' || changeType === 'TEMPORARY_ABSENCE' ? form.endDate : '',
                });
              }}
            >
              {CHANGE_TYPES.map((ct) => (
                <option
                  key={ct}
                  value={ct}
                  disabled={
                    (ct === 'END_TEMPORARY_RESIDENCE' && selectedResident?.residencyStatus !== 'TEMPORARY_RESIDENCE')
                    || (ct === 'END_TEMPORARY_ABSENCE' && selectedResident?.residencyStatus !== 'TEMPORARY_ABSENCE')
                  }
                >
                  {changeTypeLabel(t, ct)}
                </option>
              ))}
            </AppSelect>
          </Field>
          {NEW_PROFILE_TYPES.includes(form.changeType) && form.changeType !== 'BIRTH' && (
            <Field label={P.sourceExisting}>
              <AppSelect
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value as 'existing' | 'new' })}
              >
                <option value="existing">{P.sourceExisting}</option>
                <option value="new">{P.sourceNew}</option>
              </AppSelect>
            </Field>
          )}
          {!isNewProfile && (
            <Field label={t.common.resident}>
              <AppSelect value={form.residentId || undefined} placeholder={P.selectResident} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
                {residents.map((r) => (
                  <option key={r.id} value={r.id} disabled={!residentSelectable(r)}>
                    {residentOptionLabel(r)}
                  </option>
                ))}
              </AppSelect>
            </Field>
          )}
          {isNewProfile && (
            <>
              <Divider>{P.newProfileDivider}</Divider>
              <Field label={P.newFullName}>
                <Input value={form.newFullName} onChange={(e) => setForm({ ...form, newFullName: e.target.value })} required />
              </Field>
              {form.changeType !== 'BIRTH' && (
                <Field label={P.newBirthYear}>
                  <Input
                    type="number" min="1900" max={String(new Date().getFullYear())}
                    value={form.newBirthYear}
                    onChange={(e) => setForm({ ...form, newBirthYear: e.target.value })}
                    required
                  />
                </Field>
              )}
              {form.changeType === 'BIRTH' && (
                <Typography.Text type="secondary">{P.birthYearHint}</Typography.Text>
              )}
              <Field label={P.newGender}>
                <AppSelect value={form.newGender} onChange={(e) => setForm({ ...form, newGender: e.target.value as Gender })}>
                  {GENDERS.map((g) => <option key={g} value={g}>{genderLabel(t, g)}</option>)}
                </AppSelect>
              </Field>
              <Field label={t.common.phone}>
                <Input value={form.newPhoneNumber} onChange={(e) => setForm({ ...form, newPhoneNumber: e.target.value })} />
              </Field>
              <Field label={t.common.email}>
                <Input value={form.newEmail} onChange={(e) => setForm({ ...form, newEmail: e.target.value })} />
              </Field>
            </>
          )}
          <Divider>{P.periodDivider}</Divider>
          <Field label={P.startDate}>
            <AppDatePicker value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          {(form.changeType === 'TEMPORARY_RESIDENCE' || form.changeType === 'TEMPORARY_ABSENCE') && (
            <Field label={form.changeType === 'TEMPORARY_RESIDENCE' ? P.endDateExpectedResidence : P.endDateExpectedAbsence}>
              <AppDatePicker value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </Field>
          )}
          <Divider>{P.reasonDivider}</Divider>
          <Field label={P.reason} error={reasonError ?? undefined} required>
            <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          {form.changeType === 'MOVE_OUT' && (
            <Field label={P.destinationAddress}>
              <Input value={form.destinationAddress} onChange={(e) => setForm({ ...form, destinationAddress: e.target.value })} />
            </Field>
          )}
          {(form.changeType === 'MOVE_IN' || form.changeType === 'TEMPORARY_RESIDENCE') && (
            <Field label={P.sourceAddress}>
              <Input value={form.sourceAddress} onChange={(e) => setForm({ ...form, sourceAddress: e.target.value })} />
            </Field>
          )}
          {needsHeadDecision && (
            <>
              <Divider>{P.headDivider}</Divider>
              {headCandidates.length === 0 && (
                <Alert type="warning" showIcon title={P.noEligibleHead} />
              )}
              <Field label={P.newHead}>
                <AppSelect
                  value={headSuccessor.newHeadResidentId || undefined}
                  placeholder={P.selectNewHead}
                  onChange={(e) => setHeadSuccessor({ newHeadResidentId: Number(e.target.value), endHousehold: false })}
                >
                  {headCandidates.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName} · {birthYearOf(r.dateOfBirth)} · {residencyStatusLabel(t, r.residencyStatus)}
                    </option>
                  ))}
                </AppSelect>
              </Field>
              <Checkbox
                checked={headSuccessor.endHousehold}
                onChange={(e) => setHeadSuccessor({ newHeadResidentId: 0, endHousehold: e.target.checked })}
              >
                {P.endHouseholdInstead}
              </Checkbox>
            </>
          )}
        </Form>
      </Drawer>

      <Modal
        open={dupOpen}
        title={t.pages.households.duplicateTitle}
        onCancel={() => setDupOpen(false)}
        destroyOnHidden
        footer={null}
      >
        <Typography.Paragraph>{t.pages.households.duplicateBody}</Typography.Paragraph>
        {dupCandidates.map((c) => (
          <Flex key={c.id} justify="space-between" align="center" style={{ marginBottom: 8 }}>
            <Typography.Text>{c.fullName} · {birthYearOf(c.dateOfBirth)} · {t.common.apartment}: {c.apartmentNumber ?? '—'}</Typography.Text>
            <Button
              size="small" type="primary" htmlType="button"
              onClick={() => {
                setForm((current) => ({ ...current, source: 'existing', residentId: c.id, householdId: c.householdId || current.householdId }));
                setDupOpen(false);
              }}
            >
              {t.pages.households.useExistingProfile}
            </Button>
          </Flex>
        ))}
        <Flex justify="flex-end" style={{ marginTop: 12 }}>
          <Button htmlType="button" onClick={() => { setDupOpen(false); void save(true); }}>{t.pages.households.keepNewProfile}</Button>
        </Flex>
      </Modal>

      <Modal
        open={confirmEndOpen}
        title={P.endHouseholdConfirmTitle}
        onCancel={() => setConfirmEndOpen(false)}
        destroyOnHidden
        footer={null}
      >
        <Typography.Paragraph>{P.endHouseholdConfirmBody}</Typography.Paragraph>
        <Flex gap={8}>
          <Button danger type="primary" onClick={() => void doSave()}>{P.endHouseholdInstead}</Button>
          <Button onClick={() => setConfirmEndOpen(false)} htmlType="button">{t.common.cancel}</Button>
        </Flex>
      </Modal>

      {extendTarget && (
        <Modal
          open
          title={P.extendTitle.replace('{name}', String(extendTarget.residentName ?? extendTarget.residentId))}
          onCancel={() => setExtendTarget(null)}
          footer={null}
          destroyOnHidden
        >
          {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
          {extendError && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={extendError} />}
          <Typography.Text type="secondary">
            {P.extendHint.replace('{date}', String(extendTarget.expectedEndDate ?? extendTarget.endDate ?? '—'))}
          </Typography.Text>
          <Form layout="vertical" onFinish={() => void onExtend()}>
            <Field label={P.newEndDate}>
              <AppDatePicker value={extendEndDate} onChange={(e) => setExtendEndDate(e.target.value)} required />
            </Field>
            <Flex gap={8} style={{ marginTop: 12 }} wrap="wrap">
              <Button htmlType="submit" type="primary">{P.confirmExtension}</Button>
              <Button onClick={() => setExtendTarget(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </Form>
        </Modal>
      )}

      <Drawer
        title={selectedDetail ? P.detailTitle.replace('{type}', changeTypeLabel(t, selectedDetail.changeType)) : ''}
        placement="right"
        size={640}
        open={detailOpen && selectedDetail !== null}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {selectedDetail && (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t.common.resident}>{selectedDetail.residentName ?? selectedDetail.residentId}</Descriptions.Item>
            <Descriptions.Item label={t.common.household}>{selectedDetail.householdCode ?? selectedDetail.householdId}</Descriptions.Item>
            <Descriptions.Item label={t.common.apartment}>{selectedDetail.apartmentNumber ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={P.start}>{selectedDetail.startDate}</Descriptions.Item>
            <Descriptions.Item label={P.expectedEnd}>{selectedDetail.endDate ?? selectedDetail.expectedEndDate ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={P.reason}>{selectedDetail.reason ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={P.destinationAddress}>{selectedDetail.destinationAddress ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={P.sourceAddress}>{selectedDetail.sourceAddress ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={P.recordedBy}>{selectedDetail.createdBy ?? '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </div>
  );
}
