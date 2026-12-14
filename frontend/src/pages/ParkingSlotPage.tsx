import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { parkingSlotService, type VehicleBySlotView } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { ParkingSlot } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography, Checkbox } from 'antd';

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
  const [form, setForm] = useState({ code: '', area: '', description: '' });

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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        code: form.code,
        area: form.area ? form.area : undefined,
        description: form.description ? form.description : undefined,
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
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Code">
            <Input value={form.code} maxLength={20} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </Field>
          <Field label="Area">
            <Input value={form.area} maxLength={200} onChange={(e) => setForm({ ...form, area: e.target.value })} />
          </Field>
          <Field label="Description">
            <Input value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create slot' : 'Save changes'}</Button>
          {editingId !== null && (
            <Button
              onClick={() => { setEditingId(null); setForm({ code: '', area: '', description: '' }); }}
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
