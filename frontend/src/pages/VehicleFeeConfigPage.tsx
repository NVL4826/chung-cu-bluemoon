import { useCallback, useEffect, useState } from 'react';
import { vehicleFeeConfigService, type VehicleFeeConfigRequest } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { VehicleFeeConfig } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Form, InputNumber, Select, Typography } from 'antd';

export default function VehicleFeeConfigPage() {
  const [items, setItems] = useState<VehicleFeeConfig[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [antdForm] = Form.useForm();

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
        }}>Vehicle Fee Configs</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{editingId === null ? 'Create config' : 'Edit config'}</Typography.Title>
        <Form
          form={antdForm}
          layout="vertical"
          initialValues={{ vehicleType: 'MOTORBIKE', ticketType: 'MONTHLY', price: 0 }}
          onFinish={(v) => void onFinish(v)}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}
        >
          <Form.Item label="Vehicle type" name="vehicleType" rules={[{ required: true, message: 'Vehicle type' }]} style={{ marginBottom: 0 }}>
            <Select options={VEHICLE_TYPES.map((t) => ({ value: t, label: t }))} />
          </Form.Item>
          <Form.Item label="Ticket type" name="ticketType" rules={[{ required: true, message: 'Ticket type' }]} style={{ marginBottom: 0 }}>
            <Select options={[{ value: 'MONTHLY', label: 'MONTHLY' }, { value: 'DAILY', label: 'DAILY' }]} />
          </Form.Item>
          <Form.Item label="Price" name="price" rules={[{ required: true, message: 'Price' }]} style={{ marginBottom: 0 }}>
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create' : 'Save changes'}</Button>
        </Form>
      </Card>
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
    </div>
  );
}
