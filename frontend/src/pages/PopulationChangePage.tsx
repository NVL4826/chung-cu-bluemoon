import { useCallback, useEffect, useState } from 'react';
import { populationChangeService, type PopulationChangeRequest } from '../services/populationChange.service';
import { householdService, residentService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, PopulationChange, Resident } from '../types/domain';
import { CHANGE_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Flex, Form, Input, Modal, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
const HEAD_DEPARTURE_TYPES = ['MOVE_OUT', 'DEATH'];

export default function PopulationChangePage() {
  const { t } = useLocale();
  const changeTypeLabel = (v: string): string => {
    const map: Record<string, string> = {
      MOVE_IN: t.pages.populationChanges.typeMoveIn, MOVE_OUT: t.pages.populationChanges.typeMoveOut,
      TEMPORARY_RESIDENCE: t.pages.populationChanges.typeTemporaryResidence,
      TEMPORARY_ABSENCE: t.pages.populationChanges.typeTemporaryAbsence,
      BIRTH: t.pages.populationChanges.typeBirth, DEATH: t.pages.populationChanges.typeDeath,
      CHANGE_INFO: t.pages.populationChanges.typeChangeInfo,
    };
    return map[v] ?? v;
  };
  const [items, setItems] = useState<PopulationChange[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [filterResidentId, setFilterResidentId] = useState(0);
  const [filterHouseholdId, setFilterHouseholdId] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PopulationChange | null>(null);
  const [extendTarget, setExtendTarget] = useState<PopulationChange | null>(null);
  const [extendEndDate, setExtendEndDate] = useState('');
  const [form, setForm] = useState<PopulationChangeRequest>({
    residentId: 0, changeType: 'MOVE_IN', startDate: '', endDate: '', reason: '',
    destinationAddress: '', sourceAddress: '',
  });
  const [headSuccessor, setHeadSuccessor] = useState({ newHeadResidentId: 0, endHousehold: false });
  const [formOpen, setFormOpen] = useState(false);

  const selectedResident = residents.find((r) => r.id === form.residentId);
  const needsHeadDecision = Boolean(
    selectedResident?.isOwner && HEAD_DEPARTURE_TYPES.includes(form.changeType),
  );
  const headCandidates = residents.filter(
    (r) => r.householdId === selectedResident?.householdId
      && r.id !== selectedResident?.id
      && r.residencyStatus !== 'ENDED',
  );

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [changes, residents, households] = await Promise.all([
        populationChangeService.listAll(),
        residentService.listAll(),
        householdService.listAll(),
      ]);
      setItems(changes);
      setResidents(residents);
      setHouseholds(households);
      setForm((current) => (current.residentId === 0 && residents[0]
        ? { ...current, residentId: residents[0].id }
        : current));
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

  async function save() {
    setError(null);
    setSuccess(null);
    if (needsHeadDecision && !headSuccessor.newHeadResidentId && !headSuccessor.endHousehold) {
      setError(t.pages.populationChanges.chooseNewHeadError);
      return;
    }
    try {
      await populationChangeService.create({
        ...form,
        residentId: Number(form.residentId),
        endDate: form.endDate ? form.endDate : undefined,
        reason: form.reason ? form.reason : undefined,
        destinationAddress: form.destinationAddress ? form.destinationAddress : undefined,
        sourceAddress: form.sourceAddress ? form.sourceAddress : undefined,
        version: selectedResident?.version,
        newHeadResidentId: needsHeadDecision && headSuccessor.newHeadResidentId
          ? headSuccessor.newHeadResidentId : undefined,
        endHousehold: needsHeadDecision && headSuccessor.endHousehold ? true : undefined,
      });
      setSuccess(t.pages.populationChanges.recorded);
      setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
    setFormOpen(true);
  }

  function closeForm() {
    setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
    setFormOpen(false);
  }

  async function onExtend() {
    if (!extendTarget) return;
    setError(null);
    setSuccess(null);
    try {
      const resident = residents.find((r) => r.id === extendTarget.residentId);
      await populationChangeService.extendTemporaryResidence({
        residentId: extendTarget.residentId,
        householdId: extendTarget.householdId,
        newEndDate: extendEndDate,
        version: resident?.version,
      });
      setSuccess(t.pages.populationChanges.extended);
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
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.populationChanges}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.populationChanges.newChange}
          </Button>
        }
      />
      {error && !formOpen && !extendTarget && <Alert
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

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <Field label={t.pages.populationChanges.filterByResident}>
            <AppSelect value={filterResidentId} onChange={(e) => void applyResidentFilter(Number(e.target.value))}>
              <option value={0}>{t.pages.populationChanges.allResidents}</option>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.populationChanges.filterByHousehold}>
            <AppSelect value={filterHouseholdId} onChange={(e) => void applyHouseholdFilter(Number(e.target.value))}>
              <option value={0}>{t.pages.populationChanges.allHouseholds}</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
        </div>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'residentName', label: t.common.resident },
            { key: 'householdCode', label: t.common.household },
            { key: 'changeType', label: t.common.type, render: (r) => changeTypeLabel(r.changeType) },
            { key: 'startDate', label: t.pages.populationChanges.start },
            { key: 'endDate', label: t.pages.populationChanges.end, render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
            { key: 'isApproved', label: t.pages.populationChanges.approved, render: (r) => (r.isApproved ? t.common.yes : t.pages.populationChanges.pending) },
          ]}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>{t.common.view}</Button>
              {row.changeType === 'TEMPORARY_RESIDENCE' && (
                <Button
                  onClick={() => { setExtendTarget(row); setExtendEndDate(''); }}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  {t.pages.populationChanges.extendStay}
                </Button>
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={t.pages.populationChanges.newRequestTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{t.pages.populationChanges.submitRequest}</Button>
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
          <Divider>{t.pages.populationChanges.changeDivider}</Divider>
          <Field label={t.common.resident}>
            <AppSelect value={form.residentId || undefined} placeholder={t.pages.populationChanges.selectResident} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.common.type}>
            <AppSelect value={form.changeType} onChange={(e) => setForm({ ...form, changeType: e.target.value as PopulationChangeRequest['changeType'] })}>
              {CHANGE_TYPES.map((ct) => <option key={ct} value={ct}>{changeTypeLabel(ct)}</option>)}
            </AppSelect>
          </Field>
          <Divider>{t.pages.populationChanges.periodDivider}</Divider>
          <Field label={t.pages.populationChanges.startDate}>
            <AppDatePicker value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label={t.pages.populationChanges.endDate}>
            <AppDatePicker value={form.endDate ?? ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Divider>{t.pages.populationChanges.reasonDivider}</Divider>
          <Field label={t.pages.populationChanges.reason}>
            <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <Field label={t.pages.populationChanges.destinationAddress}>
            <Input value={form.destinationAddress} onChange={(e) => setForm({ ...form, destinationAddress: e.target.value })} />
          </Field>
          <Field label={t.pages.populationChanges.sourceAddress}>
            <Input value={form.sourceAddress} onChange={(e) => setForm({ ...form, sourceAddress: e.target.value })} />
          </Field>
          {needsHeadDecision && (
            <>
              <Divider>{t.pages.populationChanges.headDivider}</Divider>
              <Field label={t.pages.populationChanges.newHead}>
                <AppSelect
                  value={headSuccessor.newHeadResidentId || undefined}
                  placeholder={t.pages.populationChanges.selectNewHead}
                  onChange={(e) => setHeadSuccessor({ ...headSuccessor, newHeadResidentId: Number(e.target.value) })}
                >
                  {headCandidates.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
                </AppSelect>
              </Field>
              <Checkbox
                checked={headSuccessor.endHousehold}
                onChange={(e) => setHeadSuccessor({ ...headSuccessor, endHousehold: e.target.checked })}>{t.pages.populationChanges.endHouseholdInstead}
                               </Checkbox>
            </>
          )}
        </Form>
      </Drawer>

      {extendTarget && (
        <Modal
          open
          title={t.pages.populationChanges.extendTitle.replace('{name}', String(extendTarget.residentName ?? extendTarget.residentId))}
          onCancel={() => setExtendTarget(null)}
          footer={null}
          destroyOnHidden>
          {error && <Alert
            type='error'
            showIcon
            style={{
              marginBottom: 14
            }}
            title={error}></Alert>}
          <Typography.Text type='secondary'>
            {t.pages.populationChanges.extendHint.replace('{date}', String(extendTarget.expectedEndDate ?? extendTarget.endDate ?? '—'))}
          </Typography.Text>
          <Form layout="vertical" onFinish={() => void onExtend()}>
            <Field label={t.pages.populationChanges.newEndDate}>
              <AppDatePicker value={extendEndDate} onChange={(e) => setExtendEndDate(e.target.value)} required />
            </Field>
            <div style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              marginTop: 12,
              flexWrap: 'wrap'
            }}>
              <Button htmlType='submit' type='primary'>{t.pages.populationChanges.confirmExtension}</Button>
              <Button onClick={() => setExtendTarget(null)} htmlType='button'>{t.common.cancel}</Button>
            </div>
          </Form>
        </Modal>
      )}

      {selectedDetail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.populationChanges.detailTitle.replace('{type}', changeTypeLabel(selectedDetail.changeType))}</Typography.Title>
          <p>
            {t.common.resident}: {selectedDetail.residentName ?? selectedDetail.residentId} · {t.common.household}:{' '}
            {selectedDetail.householdCode ?? selectedDetail.householdId} · {t.common.apartment}:{' '}
            {selectedDetail.apartmentNumber ?? '—'} · {t.pages.populationChanges.start}: {selectedDetail.startDate} · {t.pages.populationChanges.end}:{' '}
            {selectedDetail.endDate ?? selectedDetail.expectedEndDate ?? '—'} · {t.pages.populationChanges.reason}: {selectedDetail.reason ?? '—'} ·
            {t.pages.populationChanges.destination}: {selectedDetail.destinationAddress ?? '—'} · {t.pages.populationChanges.source}: {selectedDetail.sourceAddress ?? '—'} ·
            {t.pages.populationChanges.recordedBy}: {selectedDetail.createdBy ?? '—'}
          </p>
        </Card>
      )}
    </div>
  );
}
