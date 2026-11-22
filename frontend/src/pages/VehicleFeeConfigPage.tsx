import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { vehicleFeeConfigService, type VehicleFeeConfigRequest } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { VehicleFeeConfig } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function VehicleFeeConfigPage() {
  const [items, setItems] = useState<VehicleFeeConfig[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<VehicleFeeConfigRequest>({
    vehicleType: 'MOTORBIKE', ticketType: 'MONTHLY', price: 0,
  });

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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (editingId === null) {
        await vehicleFeeConfigService.create({ ...form, price: Number(form.price) });
      } else {
        await vehicleFeeConfigService.update(editingId, { ...form, price: Number(form.price) });
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Vehicle Fee Configs</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <h2>{editingId === null ? 'Create config' : 'Edit config'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Vehicle type">
            <select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value as VehicleFeeConfigRequest['vehicleType'] })}>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Ticket type">
            <select value={form.ticketType} onChange={(e) => setForm({ ...form, ticketType: e.target.value as VehicleFeeConfigRequest['ticketType'] })}>
              <option value="MONTHLY">MONTHLY</option>
              <option value="DAILY">DAILY</option>
            </select>
          </Field>
          <Field label="Price">
            <input type="number" step="0.01" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} required />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create' : 'Save changes'}</button>
        </form>
      </div>
      <div className="panel">
        <ResourceTable
          columns={[
            { key: 'vehicleType', label: 'Vehicle type' },
            { key: 'ticketType', label: 'Ticket type' },
            { key: 'price', label: 'Price' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({ vehicleType: row.vehicleType, ticketType: row.ticketType, price: row.price });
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
      </div>
    </div>
  );
}
