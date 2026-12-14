import { useCallback, useEffect, useState } from 'react';
import { parkingSlotService, type VehicleBySlotView } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { ParkingSlot } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Form, Input, Typography, Checkbox } from 'antd';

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

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Parking Slots</Typography.Title>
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
          }}>{editingId === null ? 'Create parking slot' : 'Edit parking slot'}</Typography.Title>
        <Form form={antdForm} layout="vertical" onFinish={(v) => void onFinish(v)} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Form.Item label="Code" name="code" rules={[{ required: true, message: 'Code' }]} style={{ marginBottom: 0 }}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item label="Area" name="area" style={{ marginBottom: 0 }}>
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label="Description" name="description" style={{ marginBottom: 0 }}>
            <Input maxLength={200} />
          </Form.Item>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create slot' : 'Save changes'}</Button>
          {editingId !== null && (
            <Button
              onClick={() => { setEditingId(null); setForm({ code: '', area: '', description: '' }); antdForm.resetFields(); }}
              htmlType='button'>
              Cancel
            </Button>
          )}
        </Form>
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
          <Input placeholder="Slot code contains" value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)} />
          <Checkbox checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)}>Free slots only
                      </Checkbox>
          <Button onClick={() => void reload()} htmlType='button' type='primary'>Search</Button>
        </div>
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
