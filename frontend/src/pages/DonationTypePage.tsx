import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { donationTypeService, type DonationTypeDetail } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationType } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography, Checkbox } from 'antd';

export default function DonationTypePage() {
  const [items, setItems] = useState<DonationType[]>([]);
  const [keyword, setKeyword] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<DonationTypeDetail | null>(null);
  const [form, setForm] = useState({ name: '', description: '' });

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await donationTypeService.list({
        ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
        ...(activeOnly ? { active: true } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [keyword, activeOnly]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        name: form.name,
        description: form.description ? form.description : undefined,
        version: editingId !== null ? editingVersion : undefined,
      };
      if (editingId === null) {
        await donationTypeService.create(payload);
        setSuccess('Donation type created.');
      } else {
        await donationTypeService.update(editingId, payload);
        setSuccess('Donation type updated.');
      }
      setEditingId(null);
      setEditingVersion(undefined);
      setForm({ name: '', description: '' });
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onStopApplying(id: number) {
    setError(null);
    setSuccess(null);
    try {
      await donationTypeService.stopApplying(id);
      setSuccess('Donation type stopped applying.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDetail(id: number) {
    setError(null);
    try {
      setDetail(await donationTypeService.getDetail(id));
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
        }}>Donation Types</Typography.Title>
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
          }}>{editingId === null ? 'Create donation type' : 'Edit donation type'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Name">
            <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Description">
            <Input value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create' : 'Save changes'}</Button>
          {editingId !== null && (
            <Button
              onClick={() => { setEditingId(null); setEditingVersion(undefined); setForm({ name: '', description: '' }); }}
              htmlType='button'>
              Cancel
            </Button>
          )}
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
          <Input placeholder="Search keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <Checkbox checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)}>Active only
                      </Checkbox>
        </div>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'description', label: 'Description', render: (r) => r.description ?? '' },
            { key: 'active', label: 'Applying', render: (r) => (r.active ? 'Yes' : 'No') },
            { key: 'updatedAt', label: 'Updated', render: (r) => r.updatedAt ?? '' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setEditingVersion(row.version);
            setForm({ name: row.name, description: row.description ?? '' });
          }}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onDetail(row.id)} htmlType='button' size='small'>Details</Button>
              {row.active ? (
                <Button
                  onClick={() => void onStopApplying(row.id)}
                  htmlType='button'
                  size='small'
                  danger>Stop applying</Button>
              ) : null}
            </>
          )}
        />
      </Card>

      {detail && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Detail — {detail.donationType.name}</Typography.Title>
          <p>
            {detail.donationType.description ?? '—'} · Applying:{' '}
            {detail.donationType.active ? 'Yes' : 'No'}
          </p>
          <ResourceTable
            columns={[
              { key: 'name', label: 'Campaign' },
              { key: 'startDate', label: 'Start' },
              { key: 'endDate', label: 'End', render: (r) => r.endDate ?? '' },
              { key: 'status', label: 'Status', render: (r) => r.status ?? '' },
            ]}
            rows={detail.campaigns}
          />
        </Card>
      )}
    </div>
  );
}
