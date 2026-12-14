import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { complaintService } from '../services/complaint.service';
import { errorMessage } from '../services/api';
import type { Complaint, ComplaintType } from '../types/domain';
import { COMPLAINT_STATUSES, COMPLAINT_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Drawer, Flex, Form, Input, Modal, Select, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

export default function ComplaintsPage() {
  // FE-6: vai trò từ AuthContext — ADMIN quản trị, còn lại là kênh cư dân.
  const { isAdmin: adminMode } = useAuth();
  const [items, setItems] = useState<Complaint[]>([]);
  const [detail, setDetail] = useState<Complaint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [submitForm] = Form.useForm();
  const [mineFilters, setMineFilters] = useState({ title: '', from: '', to: '' });
  const [adminFilters, setAdminFilters] = useState({
    status: '', type: '', title: '', from: '', to: '', apartmentNumber: '', headName: '',
  });
  const [processing, setProcessing] = useState<{ complaint: Complaint; response: string } | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const reloadMine = useCallback(async () => {
    setError(null);
    try {
      setItems(await complaintService.listMine({
        ...(mineFilters.title.trim() ? { title: mineFilters.title.trim() } : {}),
        ...(toIso(mineFilters.from) ? { from: toIso(mineFilters.from) } : {}),
        ...(toIso(mineFilters.to) ? { to: toIso(mineFilters.to) } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [mineFilters]);

  const reloadAdmin = useCallback(async () => {
    setError(null);
    try {
      setItems(await complaintService.listForAdmin({
        ...(adminFilters.status ? { status: adminFilters.status } : {}),
        ...(adminFilters.type ? { type: adminFilters.type } : {}),
        ...(adminFilters.title.trim() ? { title: adminFilters.title.trim() } : {}),
        ...(toIso(adminFilters.from) ? { from: toIso(adminFilters.from) } : {}),
        ...(toIso(adminFilters.to) ? { to: toIso(adminFilters.to) } : {}),
        ...(adminFilters.apartmentNumber.trim() ? { apartmentNumber: adminFilters.apartmentNumber.trim() } : {}),
        ...(adminFilters.headName.trim() ? { headName: adminFilters.headName.trim() } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [adminFilters]);

  useEffect(() => {
    if (adminMode) {
      void reloadAdmin();
    } else {
      void reloadMine();
    }
  }, [adminMode, reloadAdmin, reloadMine]);

  async function onSubmit(values: { type: ComplaintType; title: string; content: string }) {
    setError(null);
    setSuccess(null);
    try {
      await complaintService.submit({
        type: values.type, title: values.title.trim(), content: values.content.trim(),
      });
      setSuccess('Complaint submitted.');
      submitForm.resetFields();
      setFormOpen(false);
      await reloadMine();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onReceive(complaint: Complaint) {
    setError(null);
    setSuccess(null);
    try {
      await complaintService.receive(complaint.id);
      setSuccess('Complaint received.');
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onProcess(values: { response: string }) {
    if (!processing) return;
    setError(null);
    setSuccess(null);
    try {
      await complaintService.process(processing.complaint.id, { response: values.response.trim() });
      setSuccess('Complaint processed.');
      setProcessing(null);
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onView(complaint: Complaint) {
    setError(null);
    try {
      setDetail(adminMode ? await complaintService.getForAdmin(complaint.id) : await complaintService.getMine(complaint.id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const columns = [
    { key: 'title', label: 'Title' },
    { key: 'type', label: 'Type' },
    { key: 'householdLabel', label: 'Household', render: (r: Complaint) => r.householdLabel ?? '' },
    { key: 'status', label: 'Status' },
    { key: 'submittedAt', label: 'Submitted at' },
    { key: 'submittedBy', label: 'Submitted by' },
  ];

  if (!adminMode) {
    return (
      <div>
        <PageHeader
          title="My complaints"
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setFormOpen(true)}>
              New complaint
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
        <Drawer
          title="Submit a complaint or suggestion"
          placement="right"
          open={formOpen}
          onClose={() => setFormOpen(false)}
          destroyOnHidden
          footer={
            <Flex justify="space-between">
              <Button onClick={() => setFormOpen(false)} htmlType='button'>Cancel</Button>
              <Button type='primary' onClick={() => submitForm.submit()}>Submit complaint</Button>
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
          <Form
            form={submitForm}
            name="submitComplaint"
            layout="vertical"
            initialValues={{ type: 'COMPLAINT' }}
            onFinish={(v) => void onSubmit(v)}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}
          >
            <Form.Item label="Complaint type" name="type" rules={[{ required: true, message: 'Complaint type' }]} style={{ marginBottom: 0 }}>
              <Select options={COMPLAINT_TYPES.map((t) => ({ value: t, label: t }))} />
            </Form.Item>
            <Form.Item label="Complaint title" name="title" rules={[{ required: true, message: 'Complaint title' }]} style={{ marginBottom: 0 }}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item label="Complaint content" name="content" rules={[{ required: true, message: 'Complaint content' }]} style={{ marginBottom: 0 }}>
              <Input maxLength={5000} />
            </Form.Item>
          </Form>
        </Drawer>
        <Card style={{
          marginBottom: 18
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Filter title">
              <Input value={mineFilters.title} onChange={(e) => setMineFilters({ ...mineFilters, title: e.target.value })} />
            </Field>
            <Field label="From">
              <AppDatePicker picker="datetime" value={mineFilters.from} onChange={(e) => setMineFilters({ ...mineFilters, from: e.target.value })} />
            </Field>
            <Field label="To">
              <AppDatePicker picker="datetime" value={mineFilters.to} onChange={(e) => setMineFilters({ ...mineFilters, to: e.target.value })} />
            </Field>
            <Button onClick={() => void reloadMine()} htmlType='button' type='primary'>Search my complaints</Button>
          </div>
        </Card>
        <Card style={{
          marginBottom: 18
        }}>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View complaint</Button>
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
              }}>{detail.title}</Typography.Title>
            <Typography.Text type='secondary'>
              {detail.type} · {detail.status} · Household: {detail.householdLabel ?? ''}
              {detail.receivedBy ? ` · Received by ${detail.receivedBy}` : ''}
              {detail.processedBy ? ` · Processed by ${detail.processedBy}` : ''}
            </Typography.Text>
            <p>{detail.content}</p>
            {detail.response && <p>Response: {detail.response}</p>}
          </Card>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Complaints" />
      {error && <Alert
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
      {processing && (
        <Modal
          open
          title={`Process complaint — ${processing.complaint.title}`}
          onCancel={() => setProcessing(null)}
          footer={null}
          destroyOnHidden
        >
          <Form
            name="processComplaint"
            layout="vertical"
            onFinish={(v) => void onProcess(v)}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}
          >
            <Form.Item label="Processing response" name="response" rules={[{ required: true, message: 'Processing response' }]} style={{ marginBottom: 0 }}>
              <Input maxLength={5000} />
            </Form.Item>
            <Button htmlType='submit' type='primary'>Confirm processing</Button>
            <Button onClick={() => setProcessing(null)} htmlType='button'>Cancel</Button>
          </Form>
        </Modal>
      )}
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Filter status">
            <AppSelect value={adminFilters.status} onChange={(e) => setAdminFilters({ ...adminFilters, status: e.target.value })}>
              <option value="">All statuses</option>
              {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter type">
            <AppSelect value={adminFilters.type} onChange={(e) => setAdminFilters({ ...adminFilters, type: e.target.value })}>
              <option value="">All types</option>
              {COMPLAINT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter title">
            <Input value={adminFilters.title} onChange={(e) => setAdminFilters({ ...adminFilters, title: e.target.value })} />
          </Field>
          <Field label="From">
            <AppDatePicker picker="datetime" value={adminFilters.from} onChange={(e) => setAdminFilters({ ...adminFilters, from: e.target.value })} />
          </Field>
          <Field label="To">
            <AppDatePicker picker="datetime" value={adminFilters.to} onChange={(e) => setAdminFilters({ ...adminFilters, to: e.target.value })} />
          </Field>
          <Field label="Apartment number">
            <Input value={adminFilters.apartmentNumber} onChange={(e) => setAdminFilters({ ...adminFilters, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Head name">
            <Input value={adminFilters.headName} onChange={(e) => setAdminFilters({ ...adminFilters, headName: e.target.value })} />
          </Field>
          <Button onClick={() => void reloadAdmin()} htmlType='button' type='primary'>Search complaints</Button>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={columns}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType='button' size='small'>View complaint</Button>
              {row.status === 'NOT_RECEIVED' && (
                <Button
                  onClick={() => void onReceive(row)}
                  htmlType='button'
                  size='small'
                  type='primary'>Receive complaint</Button>
              )}
              {row.status === 'RECEIVED' && (
                <Button
                  onClick={() => setProcessing({ complaint: row, response: '' })}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Process complaint
                </Button>
              )}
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
            }}>{detail.title}</Typography.Title>
          <Typography.Text type='secondary'>
            {detail.type} · {detail.status} · Household: {detail.householdLabel ?? ''}
            {detail.receivedBy ? ` · Received by ${detail.receivedBy}` : ''}
            {detail.processedBy ? ` · Processed by ${detail.processedBy}` : ''}
          </Typography.Text>
          <p>{detail.content}</p>
          {detail.response && <p>Response: {detail.response}</p>}
        </Card>
      )}
    </div>
  );
}
