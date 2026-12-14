import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { TOKEN_KEY } from '../services/api';

/** UC046: vai trò từ claim roles trong JWT — cư dân (không ADMIN) dùng màn tra cứu hộ mình. */
function jwtRoles(): string[] {
  try {
    const token = localStorage.getItem(TOKEN_KEY) ?? '';
    const payload = token.split('.')[1];
    if (!payload) return [];
    const parsed = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { roles?: string[] };
    return parsed.roles ?? [];
  } catch {
    return [];
  }
}
import { parkingSlotService, vehicleService, type VehicleRequest } from '../services/vehicle.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, ParkingSlot, Vehicle } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function VehiclePage() {
  const [items, setItems] = useState<Vehicle[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [plateWarning, setPlateWarning] = useState<string | null>(null);
  const [residentMode] = useState(() => !jwtRoles().includes('ADMIN'));
  const [plateKeyword, setPlateKeyword] = useState('');
  const [pendingPlateConfirm, setPendingPlateConfirm] = useState<VehicleRequest | null>(null);
  const [form, setForm] = useState<VehicleRequest>({
    householdId: 0, licensePlate: '', type: 'MOTORBIKE', registeredDate: '', parkingSlotId: null,
  });

  const reload = useCallback(async () => {
    setError(null);
    if (residentMode) {
      try {
        setItems(await vehicleService.searchMine(plateKeyword.trim() ? { plate: plateKeyword.trim() } : undefined));
      } catch (err) {
        setError(errorMessage(err));
      }
      return;
    }
    try {
      const [vehicles, households, freeSlots] = await Promise.all([
        vehicleService.list(0, 100),
        householdService.listAll(),
        parkingSlotService.listFree().catch(() => [] as ParkingSlot[]),
      ]);
      setItems(vehicles.content);
      setHouseholds(households);
      setSlots(freeSlots);
      setForm((current) => (current.householdId === 0 && households[0]
        ? { ...current, householdId: households[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [residentMode, plateKeyword]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function submitPayload(payload: VehicleRequest): Promise<boolean> {
    setError(null);
    try {
      if (editingId === null) {
        await vehicleService.create(payload);
      } else {
        await vehicleService.update(editingId, payload);
      }
      setEditingId(null);
      setPlateWarning(null);
      setPendingPlateConfirm(null);
      await reload();
      return true;
    } catch (err) {
      const message = errorMessage(err);
      // UC047/UC048: biển từng thuộc xe đã ngừng/đã huỷ — cảnh báo, chỉ lưu khi người dùng xác nhận.
      if (message.includes('PLATE_HISTORY_WARNING')) {
        setPlateWarning(message);
        setPendingPlateConfirm(payload);
      } else {
        setError(message);
      }
      return false;
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const payload: VehicleRequest = {
      ...form,
      parkingSlotId: form.parkingSlotId ?? null,
      registeredDate: form.registeredDate ? form.registeredDate : undefined,
    };
    await submitPayload(payload);
  }

  async function onConfirmPlateWarning() {
    if (pendingPlateConfirm) {
      await submitPayload({ ...pendingPlateConfirm, confirmPlateHistory: true });
    }
  }

  if (residentMode) {
    return (
      <div>
        <h1 className="page-title">My household vehicles</h1>
        {error && <div className="error-box">{error}</div>}
        <div className="panel">
          <div className="form-grid">
            <Field label="License plate">
              <input value={plateKeyword} onChange={(e) => setPlateKeyword(e.target.value)} placeholder="Plate keyword" />
            </Field>
            <button className="btn" type="button" onClick={() => void reload()}>Search</button>
          </div>
          <ResourceTable
            columns={[
              { key: 'licensePlate', label: 'Plate' },
              { key: 'type', label: 'Type' },
              { key: 'registeredDate', label: 'Registered' },
              { key: 'status', label: 'Status' },
              { key: 'parkingSlotCode', label: 'Parking slot' },
            ]}
            rows={items}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Vehicles</h1>
      {error && <div className="error-box">{error}</div>}
      {plateWarning && (
        <div className="error-box" role="alert">
          <p>{plateWarning}</p>
          <button type="button" className="btn" onClick={onConfirmPlateWarning}>
            Continue with this plate
          </button>{' '}
          <button type="button" className="btn secondary" onClick={() => { setPlateWarning(null); setPendingPlateConfirm(null); }}>
            Cancel
          </button>
        </div>
      )}
      <div className="panel">
        <h2>{editingId === null ? 'Register vehicle' : 'Edit vehicle'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Household">
            <select value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="License plate">
            <input value={form.licensePlate} onChange={(e) => setForm({ ...form, licensePlate: e.target.value })} required />
          </Field>
          <Field label="Type">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as VehicleRequest['type'] })}>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Registered date">
            <input type="date" value={form.registeredDate ?? ''} onChange={(e) => setForm({ ...form, registeredDate: e.target.value })} />
          </Field>
          <Field label="Parking slot (optional)">
            <select value={form.parkingSlotId ?? ''} onChange={(e) => setForm({ ...form, parkingSlotId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">No slot</option>
              {slots.map((s) => <option key={s.id} value={s.id}>{s.code}{s.description ? ` - ${s.description}` : ''}</option>)}
            </select>
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
        </form>
      </div>
      <div className="panel">
        <ResourceTable
          columns={[
            { key: 'licensePlate', label: 'Plate' },
            { key: 'type', label: 'Type' },
            { key: 'householdId', label: 'Household ID' },
            { key: 'registeredDate', label: 'Registered' },
            { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              householdId: row.householdId, licensePlate: row.licensePlate, type: row.type,
              registeredDate: row.registeredDate ?? '', parkingSlotId: row.parkingSlotId ?? null,
            });
          }}
          onDelete={async (row) => {
            try {
              await vehicleService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => (
            <button
              type="button" className="btn small secondary"
              onClick={() => vehicleService.toggleStatus(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
            >
              Toggle active
            </button>
          )}
        />
      </div>
    </div>
  );
}
