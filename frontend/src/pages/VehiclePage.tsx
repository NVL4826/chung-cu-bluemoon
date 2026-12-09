import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { vehicleService, type VehicleRequest } from '../services/vehicle.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Household, Vehicle } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function VehiclePage() {
  const [items, setItems] = useState<Vehicle[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<VehicleRequest>({
    householdId: 0, licensePlate: '', type: 'MOTORBIKE', registeredDate: '',
  });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [vehicles, householdPage] = await Promise.all([
        vehicleService.list(0, 100),
        householdService.list(0, 200),
      ]);
      setItems(vehicles.content);
      setHouseholds(householdPage.content);
      setForm((current) => (current.householdId === 0 && householdPage.content[0]
        ? { ...current, householdId: householdPage.content[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const payload: VehicleRequest = {
        ...form,
        registeredDate: form.registeredDate ? form.registeredDate : undefined,
      };
      if (editingId === null) {
        await vehicleService.create(payload);
      } else {
        await vehicleService.update(editingId, payload);
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Vehicles</h1>
      {error && <div className="error-box">{error}</div>}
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
              registeredDate: row.registeredDate ?? '',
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
