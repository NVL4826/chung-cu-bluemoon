import { useCallback, useEffect, useState } from 'react';
import { donationTypeService, type DonationTypeDetail } from '../services/donation.service';
import { errorMessage } from '../services/api';
import type { DonationType } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Drawer, Flex, Form, Input, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

export default function DonationTypePage() {
  const [items, setItems] = useState<DonationType[]>([]);
  const [keyword, setKeyword] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [detail, setDetail] = useState<DonationTypeDetail | null>(null);
  const [, setForm] = useState({ name: '', description: '' });
  const [antdForm] = Form.useForm();
  const [formOpen, setFormOpen] = useState(false);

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

  async function onFinish(values: { name: string; description?: string }) {
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        name: values.name,
        description: values.description ? values.description : undefined,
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
      antdForm.resetFields();
      setFormOpen(false);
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

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ name: '', description: '' });
    antdForm.resetFields();
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm({ name: '', description: '' });
    antdForm.resetFields();
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title="Donation Types"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            New donation type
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

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <Input aria-label="Search keyword" placeholder="Search keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <Checkbox checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)}>Active only
                      </Checkbox>
        </div>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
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
            antdForm.setFieldsValue({ name: row.name, description: row.description ?? '' });
            setFormOpen(true);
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

      <Drawer
        title={editingId === null ? 'Create donation type' : 'Edit donation type'}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>Cancel</Button>
            <Button type='primary' onClick={() => antdForm.submit()}>{editingId === null ? 'Create' : 'Save changes'}</Button>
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
        <Form form={antdForm} layout="vertical" onFinish={(v) => void onFinish(v)}>
          <Form.Item label="Name" name="name" rules={[{ required: true, message: 'Name' }]}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="Description" name="description">
            <Input maxLength={500} />
          </Form.Item>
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
            }}>Detail — {detail.donationType.name}</Typography.Title>
          <p>
            {detail.donationType.description ?? '—'} · Applying:{' '}
            {detail.donationType.active ? 'Yes' : 'No'}
          </p>
          <ResourceTable
            pagination={false}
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
