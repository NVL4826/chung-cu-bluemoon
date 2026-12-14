import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { donationCampaignService, donationTypeService, type DonationCampaignRequest } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationCampaign, DonationType } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography, Checkbox } from 'antd';

export default function DonationCampaignPage() {
  const [items, setItems] = useState<DonationCampaign[]>([]);
  const [donationTypes, setDonationTypes] = useState<DonationType[]>([]);
  const [onlyActive, setOnlyActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<DonationCampaignRequest>({
    name: '', description: '', startDate: '', endDate: '', targetAmount: 0, donationTypeId: 0,
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [campaigns, types] = await Promise.all([
        onlyActive ? donationCampaignService.listActive() : donationCampaignService.listAll(),
        donationTypeService.listActive(),
      ]);
      setItems(campaigns);
      setDonationTypes(types);
      setForm((current) => (current.donationTypeId === 0 && types[0]
        ? { ...current, donationTypeId: types[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [onlyActive]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const payload: DonationCampaignRequest = {
        ...form,
        donationTypeId: Number(form.donationTypeId),
        endDate: form.endDate ? form.endDate : undefined,
        targetAmount: form.targetAmount ? Number(form.targetAmount) : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await donationCampaignService.create(payload);
      } else {
        await donationCampaignService.update(editingId, payload);
      }
      setEditingId(null);
      setEditingVersion(undefined);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function runLifecycle(action: (id: number) => Promise<unknown>, id: number, message: string) {
    setError(null);
    setSuccess(null);
    try {
      await action(id);
      setSuccess(message);
      await reload();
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
        }}>Donation Campaigns</Typography.Title>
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
          }}>{editingId === null ? 'Create campaign' : 'Edit campaign'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Description">
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </Field>
          <Field label="Start date">
            <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label="End date">
            <Input type="date" value={form.endDate ?? ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Target amount">
            <Input type="number" step="0.01" min="0" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: Number(e.target.value) })} />
          </Field>
          <Field label="Donation type">
            <AppSelect value={form.donationTypeId} onChange={(e) => setForm({ ...form, donationTypeId: Number(e.target.value) })} required>
              {donationTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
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
          <Checkbox checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)}>Active only
                      </Checkbox>
        </div>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'donationTypeName', label: 'Donation type', render: (r) => r.donationTypeName ?? '' },
            { key: 'startDate', label: 'Start' },
            { key: 'endDate', label: 'End' },
            { key: 'targetAmount', label: 'Target' },
            { key: 'totalDonated', label: 'Donated' },
            { key: 'remainingAmount', label: 'Remaining' },
            { key: 'totalDonors', label: 'Donations' },
            { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') },
            {
              key: 'status', label: 'Status',
              render: (r) => (r.closedByTime ? 'Closed (time ended)' : r.displayStatus ?? r.status ?? ''),
            },
          ]}
          rows={items}
          onDelete={async (row) => {
            try {
              await donationCampaignService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => (
            <>
              {(!row.status || row.status === 'DRAFT' || row.status === 'OPEN') && (
                <Button
                  onClick={() => {
                    setEditingId(row.id);
                    setEditingVersion(row.version);
                    setForm({
                      name: row.name, description: row.description, startDate: row.startDate,
                      endDate: row.endDate ?? '', targetAmount: row.targetAmount ?? 0,
                      donationTypeId: row.donationTypeId ?? donationTypes[0]?.id ?? 0,
                    });
                  }}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Edit
                </Button>
              )}
              {row.status === 'DRAFT' && (
                <>
                  <Button
                    onClick={() => void runLifecycle(donationCampaignService.open, row.id, 'Donation campaign opened.')}
                    htmlType='button'
                    size='small'
                    type='primary'>Open campaign</Button>
                  <Button
                    onClick={() => void runLifecycle(donationCampaignService.cancelDraft, row.id, 'Donation campaign draft cancelled.')}
                    htmlType='button'
                    size='small'
                    danger>Cancel draft</Button>
                </>
              )}
              {row.status === 'OPEN' && (
                <Button
                  onClick={() => void runLifecycle(donationCampaignService.close, row.id, 'Donation campaign closed.')}
                  htmlType='button'
                  size='small'
                  danger>Close campaign</Button>
              )}
            </>
          )}
        />
      </Card>
    </div>
  );
}
