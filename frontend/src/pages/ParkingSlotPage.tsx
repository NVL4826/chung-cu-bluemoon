import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { parkingSlotService, type VehicleBySlotView } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { ParkingSlot } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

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
      <h1 className="page-title">Parking Slots</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>{editingId === null ? 'Create parking slot' : 'Edit parking slot'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Code">
            <input value={form.code} maxLength={20} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </Field>
          <Field label="Area">
            <input value={form.area} maxLength={200} onChange={(e) => setForm({ ...form, area: e.target.value })} />
          </Field>
          <Field label="Description">
            <input value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create slot' : 'Save changes'}</button>
          {editingId !== null && (
            <button
              className="btn secondary" type="button"
              onClick={() => { setEditingId(null); setForm({ code: '', area: '', description: '' }); }}
            >
              Cancel
            </button>
          )}
        </form>
      </div>

      <div className="panel">
        <div className="toolbar">
          <input placeholder="Slot code contains" value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)} />
          <label className="checkbox-row">
            <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} />
            Free slots only
          </label>
          <button className="btn" type="button" onClick={() => void reload()}>Search</button>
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
              <button type="button" className="btn small secondary" onClick={() => void onViewVehicle(row.id)}>View vehicle</button>
              {!row.stopped && (
                <button type="button" className="btn small danger" onClick={() => void onStopUsing(row.id)}>Stop using</button>
              )}
            </>
          )}
        />
      </div>

      {slotVehicle && (
        <div className="panel">
          <h2>Vehicle at slot {slotVehicle.slot.code}</h2>
          {slotVehicle.vehicle ? (
            <p>
              Plate: {slotVehicle.vehicle.licensePlate} · Type: {slotVehicle.vehicle.type} · Status:{' '}
              {slotVehicle.vehicle.status ?? '—'} · Apartment: {slotVehicle.vehicle.apartmentNumber ?? '—'} ·
              Head of household: {slotVehicle.vehicle.householdHeadName ?? '—'}
            </p>
          ) : (
            <p className="empty">No vehicle is currently parked here.</p>
          )}
        </div>
      )}
    </div>
  );
}
