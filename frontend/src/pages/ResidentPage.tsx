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
import { Alert, Button, Card, Divider, Drawer, Flex, Form, Input, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const EMPTY_FORM: ResidentRequest = {
  householdId: 0, fullName: '', dateOfBirth: '', gender: 'MALE', idCardNumber: '',
  relationshipWithOwner: 'CHILD', isOwner: false, phoneNumber: '', email: '',
};

export default function ResidentPage() {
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
        title="Residents"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            New resident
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
          <Input aria-label="Apartment number" placeholder="Apartment number" value={filters.apartmentNumber} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })} />
          <Input aria-label="Full name" placeholder="Full name" value={filters.name} onChange={(e) => setFilters({ ...filters, name: e.target.value })} />
          <Input aria-label="Phone (digits, min 3)" placeholder="Phone (digits, min 3)" value={filters.phone} onChange={(e) => setFilters({ ...filters, phone: e.target.value })} />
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
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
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

      <Drawer
        title={editingId === null ? 'Add resident' : 'Edit resident'}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>Cancel</Button>
            <Button type='primary' onClick={() => void save()}>{editingId === null ? 'Create' : 'Save changes'}</Button>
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
          <Divider>Household</Divider>
          <Field label="Household">
            <AppSelect value={form.householdId || undefined} placeholder="Select household" onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Divider>Resident</Divider>
          <Field label="Full name">
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          </Field>
          <Field label="Date of birth">
            <AppDatePicker value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required />
          </Field>
          <Field label="Gender">
            <AppSelect value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as ResidentRequest['gender'] })}>
              {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
            </AppSelect>
          </Field>
          <Divider>Contact</Divider>
          <Field label="ID card number">
            <Input value={form.idCardNumber} onChange={(e) => setForm({ ...form, idCardNumber: e.target.value })} />
          </Field>
          <Field label="Phone number">
            <Input value={form.phoneNumber ?? ''} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Divider>Relationship</Divider>
          <Field label="Relationship with owner">
            <AppSelect value={form.relationshipWithOwner} onChange={(e) => setForm({ ...form, relationshipWithOwner: e.target.value as ResidentRequest['relationshipWithOwner'] })}>
              {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
            </AppSelect>
          </Field>
          <Checkbox
            checked={form.isOwner}
            onChange={(e) => setForm({ ...form, isOwner: e.target.checked })}>Household owner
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
