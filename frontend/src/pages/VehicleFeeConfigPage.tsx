import { useCallback, useEffect, useState } from 'react';
import { vehicleFeeConfigService, type VehicleFeeConfigRequest } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { VehicleFeeConfig } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Drawer, Flex, Form, InputNumber, Select } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const INITIAL_VALUES: VehicleFeeConfigRequest = { vehicleType: 'MOTORBIKE', ticketType: 'MONTHLY', price: 0 };

export default function VehicleFeeConfigPage() {
  const [items, setItems] = useState<VehicleFeeConfig[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [antdForm] = Form.useForm();
  const [formOpen, setFormOpen] = useState(false);

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await vehicleFeeConfigService.listAll());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onFinish(values: VehicleFeeConfigRequest) {
    setError(null);
    try {
      const payload = { ...values, price: Number(values.price) };
      if (editingId === null) {
        await vehicleFeeConfigService.create(payload);
      } else {
        await vehicleFeeConfigService.update(editingId, payload);
      }
      setEditingId(null);
      antdForm.resetFields();
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    antdForm.resetFields();
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    antdForm.resetFields();
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title="Vehicle Fee Configs"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            New config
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
        <ResourceTable
          columns={[
            { key: 'vehicleType', label: 'Vehicle type' },
            { key: 'ticketType', label: 'Ticket type' },
            { key: 'price', label: 'Price' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            antdForm.setFieldsValue({ vehicleType: row.vehicleType, ticketType: row.ticketType, price: row.price });
            setFormOpen(true);
          }}
          onDelete={async (row) => {
            try {
              await vehicleFeeConfigService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        />
      </Card>

      <Drawer
        title={editingId === null ? 'Create config' : 'Edit config'}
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
        <Form
          form={antdForm}
          layout="vertical"
          initialValues={INITIAL_VALUES}
          onFinish={(v) => void onFinish(v)}
        >
          <Form.Item label="Vehicle type" name="vehicleType" rules={[{ required: true, message: 'Vehicle type' }]}>
            <Select options={VEHICLE_TYPES.map((t) => ({ value: t, label: t }))} />
          </Form.Item>
          <Form.Item label="Ticket type" name="ticketType" rules={[{ required: true, message: 'Ticket type' }]}>
            <Select options={[{ value: 'MONTHLY', label: 'MONTHLY' }, { value: 'DAILY', label: 'DAILY' }]} />
          </Form.Item>
          <Form.Item label="Price" name="price" rules={[{ required: true, message: 'Price' }]}>
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
