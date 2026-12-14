import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { householdService, residentService, type ResidentListParams } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, Resident, ResidentDetail, ResidentRequest } from '../types/domain';
import { GENDERS, RELATIONSHIPS } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography, Checkbox } from 'antd';

export default function ResidentPage() {
  const [items, setItems] = useState<Resident[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<ResidentDetail | null>(null);
  const [form, setForm] = useState<ResidentRequest>({
    householdId: 0, fullName: '', dateOfBirth: '', gender: 'MALE', idCardNumber: '',
    relationshipWithOwner: 'CHILD', isOwner: false, phoneNumber: '', email: '',
  });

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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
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
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Residents</Typography.Title>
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
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{editingId === null ? 'Add resident' : 'Edit resident'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Household">
            <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="Full name">
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required />
          </Field>
          <Field label="Gender">
            <AppSelect value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as ResidentRequest['gender'] })}>
              {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
            </AppSelect>
          </Field>
          <Field label="ID card number">
            <Input value={form.idCardNumber} onChange={(e) => setForm({ ...form, idCardNumber: e.target.value })} />
          </Field>
          <Field label="Phone number">
            <Input value={form.phoneNumber ?? ''} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Relationship with owner">
            <AppSelect value={form.relationshipWithOwner} onChange={(e) => setForm({ ...form, relationshipWithOwner: e.target.value as ResidentRequest['relationshipWithOwner'] })}>
              {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
            </AppSelect>
          </Field>
          <Checkbox
            checked={form.isOwner}
            onChange={(e) => setForm({ ...form, isOwner: e.target.checked })}>Household owner
                      </Checkbox>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create' : 'Save changes'}</Button>
        </form>
      </Card>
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
          <Input placeholder="Apartment number" value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          <Input placeholder="Full name" value={filters.name} onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
          <Input placeholder="Phone (digits, min 3)" value={filters.phone} onChange={(e) => setFilters({ ...filters, phone: e.target.value })} />
          <AppSelect aria-label="Residency scope" value={filters.scope} onChange={(e) => setFilters({ ...filters, scope: e.target.value })}>
            <option value="RESIDING">Residing</option>
            <option value="ENDED">Ended</option>
            <option value="ALL">All</option>
          </AppSelect>
          <AppSelect aria-label="Residency status" value={filters.residencyStatus} onChange={(e) => setFilters({ ...filters, residencyStatus: e.target.value })}>
            <option value="">All residency statuses</option>
            <option value="PERMANENT">Permanent</option>
            <option value="TEMPORARY_RESIDENCE">Temporary residence</option>
            <option value="TEMPORARY_ABSENCE">Temporary absence</option>
            <option value="ENDED">Ended</option>
          </AppSelect>
          <Button onClick={applyFilters} htmlType='button' type='primary'>Search</Button>
        </div>
        <ResourceTable
          pagination={false}
          columns={[
            { key: 'fullName', label: 'Name' },
            { key: 'apartmentNumber', label: 'Apartment', render: (r) => r.apartmentNumber ?? '' },
            { key: 'householdCode', label: 'Household' },
            { key: 'dateOfBirth', label: 'Date of birth' },
            { key: 'gender', label: 'Gender' },
            { key: 'phoneNumber', label: 'Phone', render: (r) => r.phoneNumber ?? '' },
            { key: 'idCardNumber', label: 'ID card' },
            { key: 'relationshipWithOwner', label: 'Relationship' },
            { key: 'householdRole', label: 'Household role', render: (r) => r.householdRole ?? '' },
            { key: 'residencyStatus', label: 'Residency status', render: (r) => r.residencyStatus ?? '' },
            { key: 'expectedEndDate', label: 'Expected end', render: (r) => r.expectedEndDate ?? '' },
            { key: 'isOwner', label: 'Owner', render: (r) => (r.isOwner ? 'Yes' : 'No') },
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
            <Button onClick={() => void onDetail(row)} htmlType='button' size='small'>Details</Button>
          )}
        />
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginTop: 12,
          fontSize: 14
        }}>
          <Button disabled={page === 0} onClick={() => setPage(page - 1)} htmlType='button' size='small'>Previous</Button>
          <span>Page {page + 1} · {total} total</span>
          <Button disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)} htmlType='button' size='small'>Next</Button>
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
            }}>Detail — {detail.resident.fullName}</Typography.Title>
          <p>
            Household: {detail.householdCode ?? '—'} ({detail.apartmentNumber ?? '—'}) · Household status:{' '}
            {detail.householdStatus ?? '—'} · {detail.householdIsCurrent ? 'Current household' : 'Last household'} ·
            Head: {detail.headName ?? '—'} · Role: {detail.householdRole ?? '—'} · Residency status:{' '}
            {detail.resident.residencyStatus ?? '—'}
            {detail.resident.expectedEndDate ? ` · Expected end: ${detail.resident.expectedEndDate}` : ''}
          </p>
          <Typography.Title
            level={3}
            style={{
              marginTop: 0
            }}>Population history</Typography.Title>
          <ResourceTable
          pagination={false}
            columns={[
              { key: 'changeType', label: 'Type' },
              { key: 'startDate', label: 'Start' },
              { key: 'endDate', label: 'End', render: (r) => r.endDate ?? r.expectedEndDate ?? '' },
              { key: 'reason', label: 'Reason', render: (r) => r.reason ?? '' },
            ]}
            rows={detail.history.content}
          />
        </Card>
      )}
    </div>
  );
}
