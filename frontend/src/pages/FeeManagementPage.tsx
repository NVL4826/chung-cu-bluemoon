import { useCallback, useEffect, useState } from 'react';
import { feeCollectionService, feeTypeService, type FeeTypeRequest } from '../services/fee.service';
import { errorMessage } from '../services/api';
import type { FeeCalculationType, FeeCollection, FeeType } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Divider, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

export default function FeeManagementPage() {
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [collections, setCollections] = useState<FeeCollection[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const emptyTypeForm: FeeTypeRequest = { name: '', description: '', calculationType: 'PER_AREA' };
  const [typeForm, setTypeForm] = useState<FeeTypeRequest>(emptyTypeForm);
  const [formOpen, setFormOpen] = useState(false);
  const [stopTarget, setStopTarget] = useState<FeeType | null>(null);
  const [statsMonth, setStatsMonth] = useState('');
  const [stats, setStats] = useState<Record<string, number> | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [feeTypes, page] = await Promise.all([
        feeTypeService.listAll(),
        feeCollectionService.list(0, 50),
      ]);
      setFeeTypes(feeTypes);
      setCollections(page.content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function saveType() {
    setError(null);
    try {
      if (editingTypeId === null) {
        await feeTypeService.create(typeForm);
      } else {
        await feeTypeService.update(editingTypeId, { ...typeForm, version: editingVersion });
      }
      setEditingTypeId(null);
      setEditingVersion(undefined);
      setTypeForm(emptyTypeForm);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title="Fees"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(true); }}>
            New fee type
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

      <Drawer
        title={editingTypeId === null ? 'New fee type' : 'Edit fee type'}
        placement="right"
        open={formOpen}
        onClose={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(false); }}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(false); }} htmlType='button'>Cancel</Button>
            <Button type='primary' onClick={() => void saveType()}>{editingTypeId === null ? 'Create fee type' : 'Save changes'}</Button>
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
        <Form layout="vertical" onFinish={() => void saveType()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>Fee type</Divider>
          <Field label="Name">
            <Input value={typeForm.name} maxLength={100} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} required />
          </Field>
          <Field label="Description (optional)">
            <Input value={typeForm.description ?? ''} maxLength={500} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} />
          </Field>
          <Field label="Expected calculation">
            <AppSelect
              value={typeForm.calculationType}
              onChange={(e) => setTypeForm({ ...typeForm, calculationType: e.target.value as FeeCalculationType })}
              required
            >
              <option value="PER_AREA">By apartment area</option>
              <option value="PER_VEHICLE">Fixed per vehicle</option>
              <option value="COLLECTION_ON_BEHALF">Collected on behalf, per household</option>
            </AppSelect>
          </Field>
        </Form>
      </Drawer>
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Fee types</Typography.Title>
        <ResourceTable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'description', label: 'Description', render: (r) => r.description ?? '' },
            { key: 'calculationType', label: 'Expected calculation' },
            { key: 'active', label: 'Applying', render: (r) => (r.active ? 'Yes' : 'No') },
          ]}
          rows={feeTypes}
          onEdit={(row) => {
            setEditingTypeId(row.id);
            setEditingVersion(row.version);
            setTypeForm({ name: row.name, description: row.description ?? '', calculationType: row.calculationType });
            setFormOpen(true);
          }}
          extraActions={(row) => row.active ? (
            <Button
              onClick={() => setStopTarget(row)}
              htmlType='button'
              size='small'
              danger>
              Stop applying
            </Button>
          ) : null}
        />
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Fee collections</Typography.Title>
        <Typography.Text type='secondary'>
          Fee items are generated by issuing a fee batch (see Fee Batches); payments are recorded against invoices.
        </Typography.Text>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', marginTop: 16 }}>
          <Field label="Statistics month">
            <AppDatePicker picker="month" value={statsMonth} onChange={(e) => setStatsMonth(e.target.value)} />
          </Field>
          <Button
            onClick={() => {
              if (!statsMonth) return;
              feeCollectionService.statistics(statsMonth).then(setStats).catch((err) => setError(errorMessage(err)));
            }}
            htmlType='button'>
            Show statistics
          </Button>
        </div>
        {stats && (
          <p>
            Expected: {stats.expectedAmount} · Collected: {stats.collectedAmount} · Remaining:{' '}
            {stats.remainingAmount} · Rate: {stats.collectionRate}%
          </p>
        )}
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Household' },
            { key: 'feeTypeName', label: 'Fee type' },
            { key: 'yearMonth', label: 'Month' },
            { key: 'amount', label: 'Amount' },
            { key: 'isPaid', label: 'Paid', render: (r) => (r.isPaid ? 'Yes' : 'No') },
          ]}
          rows={collections}
        />
      </Card>

      <Modal
        open={stopTarget !== null}
        title="Stop applying fee type"
        onOk={() => {
          const row = stopTarget;
          setStopTarget(null);
          if (row) feeTypeService.stopApplying(row.id).then(reload).catch((err) => setError(errorMessage(err)));
        }}
        onCancel={() => setStopTarget(null)}
        okText="Confirm stop applying"
        okType="danger"
        cancelText="Cancel"
        destroyOnHidden
      >
        <Typography.Text>Stop applying fee type{stopTarget ? ` "${stopTarget.name}"` : ''}?</Typography.Text>
      </Modal>
    </div>
  );
}
