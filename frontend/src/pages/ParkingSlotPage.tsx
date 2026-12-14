import { useCallback, useEffect, useState } from 'react';
import { parkingSlotService, type VehicleBySlotView } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { ParkingSlot } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Drawer, Flex, Form, Input, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

function slotStatus(slot: ParkingSlot): string {
  if (slot.occupancyStatus) return slot.occupancyStatus;
  if (slot.stopped) return 'STOPPED';
  if (slot.occupied) return 'OCCUPIED';
  return 'EMPTY';
}

export default function ParkingSlotPage() {
  const [items, setItems] = useState<ParkingSlot[]>([]);
  const [codeFilter, setCodeFilter] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [slotVehicle, setSlotVehicle] = useState<VehicleBySlotView | null>(null);
  const [, setForm] = useState({ code: '', area: '', description: '' });
  const [antdForm] = Form.useForm();
  const [formOpen, setFormOpen] = useState(false);

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await parkingSlotService.list({
        ...(codeFilter.trim() ? { code: codeFilter.trim() } : {}),
        ...(freeOnly ? { free: true } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [codeFilter, freeOnly]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onFinish(values: { code: string; area?: string; description?: string }) {
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        code: values.code,
        area: values.area ? values.area : undefined,
        description: values.description ? values.description : undefined,
      };
      if (editingId === null) {
        await parkingSlotService.create(payload);
        setSuccess('Parking slot created.');
      } else {
        await parkingSlotService.update(editingId, payload);
        setSuccess('Parking slot updated.');
      }
      setEditingId(null);
      setForm({ code: '', area: '', description: '' });
      antdForm.resetFields();
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onStopUsing(id: number) {
    setError(null);
    setSuccess(null);
    try {
      await parkingSlotService.stopUsing(id);
      setSuccess('Parking slot stopped.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onViewVehicle(id: number) {
    setError(null);
    try {
      setSlotVehicle(await parkingSlotService.vehicleBySlot(id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm({ code: '', area: '', description: '' });
    antdForm.resetFields();
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setForm({ code: '', area: '', description: '' });
    antdForm.resetFields();
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title="Parking Slots"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            New parking slot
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
          <Input aria-label="Slot code contains" placeholder="Slot code contains" value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)} />
          <Checkbox checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)}>Free slots only
                      </Checkbox>
          <Button onClick={() => void reload()} htmlType='button' type='primary'>Search</Button>
        </div>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'code', label: 'Code' },
            { key: 'area', label: 'Area', render: (r) => r.area ?? '' },
            { key: 'description', label: 'Description', render: (r) => r.description ?? '' },
            { key: 'occupancyStatus', label: 'Status', render: (r) => slotStatus(r) },
            { key: 'currentVehiclePlate', label: 'Current vehicle', render: (r) => r.currentVehiclePlate ?? '' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({ code: row.code, area: row.area ?? '', description: row.description ?? '' });
            antdForm.setFieldsValue({ code: row.code, area: row.area ?? '', description: row.description ?? '' });
            setFormOpen(true);
          }}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onViewVehicle(row.id)} htmlType='button' size='small'>View vehicle</Button>
              {!row.stopped && (
                <Button
                  onClick={() => void onStopUsing(row.id)}
                  htmlType='button'
                  size='small'
                  danger>Stop using</Button>
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={editingId === null ? 'Create parking slot' : 'Edit parking slot'}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>Cancel</Button>
            <Button type='primary' onClick={() => antdForm.submit()}>{editingId === null ? 'Create slot' : 'Save changes'}</Button>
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
          <Form.Item label="Code" name="code" rules={[{ required: true, message: 'Code' }]}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item label="Area" name="area">
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label="Description" name="description">
            <Input maxLength={200} />
          </Form.Item>
        </Form>
      </Drawer>

      {slotVehicle && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Vehicle at slot {slotVehicle.slot.code}</Typography.Title>
          {slotVehicle.vehicle ? (
            <p>
              Plate: {slotVehicle.vehicle.licensePlate} · Type: {slotVehicle.vehicle.type} · Status:{' '}
              {slotVehicle.vehicle.status ?? '—'} · Apartment: {slotVehicle.vehicle.apartmentNumber ?? '—'} ·
              Head of household: {slotVehicle.vehicle.householdHeadName ?? '—'}
            </p>
          ) : (
            <Typography.Text type='secondary'>No vehicle is currently parked here.</Typography.Text>
          )}
        </Card>
      )}
    </div>
  );
}
