import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { populationChangeService, type PopulationChangeRequest } from '../services/populationChange.service';
import { householdService, residentService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, PopulationChange, Resident } from '../types/domain';
import { CHANGE_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography, Checkbox } from 'antd';
const HEAD_DEPARTURE_TYPES = ['MOVE_OUT', 'DEATH'];

export default function PopulationChangePage() {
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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (needsHeadDecision && !headSuccessor.newHeadResidentId && !headSuccessor.endHousehold) {
      setError('Choose a new head or end the household');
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
      setSuccess('Population change recorded and effective immediately.');
      setHeadSuccessor({ newHeadResidentId: 0, endHousehold: false });
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onExtend(event: FormEvent) {
    event.preventDefault();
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
      setSuccess('Temporary residence extended.');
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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Population Changes</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={success}></Alert>}
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>New request</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Resident">
            <AppSelect value={form.residentId} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label="Type">
            <AppSelect value={form.changeType} onChange={(e) => setForm({ ...form, changeType: e.target.value as PopulationChangeRequest['changeType'] })}>
              {CHANGE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Start date">
            <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label="End date">
            <Input type="date" value={form.endDate ?? ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Reason">
            <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <Field label="Destination address">
            <Input value={form.destinationAddress} onChange={(e) => setForm({ ...form, destinationAddress: e.target.value })} />
          </Field>
          <Field label="Source address">
            <Input value={form.sourceAddress} onChange={(e) => setForm({ ...form, sourceAddress: e.target.value })} />
          </Field>
          {needsHeadDecision && (
            <>
              <Field label="New head of household">
                <AppSelect
                  value={headSuccessor.newHeadResidentId}
                  onChange={(e) => setHeadSuccessor({ ...headSuccessor, newHeadResidentId: Number(e.target.value) })}
                >
                  <option value={0}>Select new head</option>
                  {headCandidates.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
                </AppSelect>
              </Field>
              <Checkbox
                checked={headSuccessor.endHousehold}
                onChange={(e) => setHeadSuccessor({ ...headSuccessor, endHousehold: e.target.checked })}>End the household instead
                              </Checkbox>
            </>
          )}
          <Button htmlType='submit' type='primary'>Submit request</Button>
        </form>
      </Card>

      {extendTarget && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Extend temporary residence — {extendTarget.residentName ?? extendTarget.residentId}</Typography.Title>
          <Typography.Text type='secondary'>
            Only within the 15-day window before the expected end date ({extendTarget.expectedEndDate ?? extendTarget.endDate ?? '—'});
            the new end date must be later and no more than 2 years after it.
          </Typography.Text>
          <form onSubmit={onExtend} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="New end date">
              <Input type="date" value={extendEndDate} onChange={(e) => setExtendEndDate(e.target.value)} required />
            </Field>
            <Button htmlType='submit' type='primary'>Confirm extension</Button>
            <Button onClick={() => setExtendTarget(null)} htmlType='button'>Cancel</Button>
          </form>
        </Card>
      )}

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
          <Field label="Filter by resident">
            <AppSelect value={filterResidentId} onChange={(e) => void applyResidentFilter(Number(e.target.value))}>
              <option value={0}>All residents</option>
              {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter by household">
            <AppSelect value={filterHouseholdId} onChange={(e) => void applyHouseholdFilter(Number(e.target.value))}>
              <option value={0}>All households</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
        </div>
        <ResourceTable
          columns={[
            { key: 'residentName', label: 'Resident' },
            { key: 'householdCode', label: 'Household' },
            { key: 'changeType', label: 'Type' },
            { key: 'startDate', label: 'Start' },
            { key: 'endDate', label: 'End', render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
            { key: 'isApproved', label: 'Approved', render: (r) => (r.isApproved ? 'Yes' : 'Pending') },
          ]}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View</Button>
              {row.changeType === 'TEMPORARY_RESIDENCE' && (
                <Button
                  onClick={() => { setExtendTarget(row); setExtendEndDate(''); }}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Extend stay
                </Button>
              )}
            </>
          )}
        />
      </Card>

      {selectedDetail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Detail — {selectedDetail.changeType}</Typography.Title>
          <p>
            Resident: {selectedDetail.residentName ?? selectedDetail.residentId} · Household:{' '}
            {selectedDetail.householdCode ?? selectedDetail.householdId} · Apartment:{' '}
            {selectedDetail.apartmentNumber ?? '—'} · Start: {selectedDetail.startDate} · End:{' '}
            {selectedDetail.endDate ?? selectedDetail.expectedEndDate ?? '—'} · Reason: {selectedDetail.reason ?? '—'} ·
            Destination: {selectedDetail.destinationAddress ?? '—'} · Source: {selectedDetail.sourceAddress ?? '—'} ·
            Recorded by: {selectedDetail.createdBy ?? '—'}
          </p>
        </Card>
      )}
    </div>
  );
}
