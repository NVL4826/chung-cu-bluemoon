import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { vehicleFeeService, vehicleService } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { Vehicle, VehicleFee } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

export default function VehicleFeePage() {
  const [items, setItems] = useState<VehicleFee[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ vehicleId: 0, monthYear: '', ticketType: 'MONTHLY', day: '' });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [queryForm, setQueryForm] = useState({ vehicleId: 0, monthYear: '' });

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [fees, vehicleList] = await Promise.all([
        vehicleFeeService.list(0, 100),
        vehicleService.listAll(),
      ]);
      setItems(fees.content);
      setVehicles(vehicleList);
      setForm((current) => (current.vehicleId === 0 && vehicleList[0]
        ? { ...current, vehicleId: vehicleList[0].id }
        : current));
      setQueryForm((current) => (current.vehicleId === 0 && vehicleList[0]
        ? { ...current, vehicleId: vehicleList[0].id }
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
      const payload = {
        vehicleId: Number(form.vehicleId),
        monthYear: form.monthYear || undefined,
        ticketType: form.ticketType,
        day: form.day || undefined,
      };
      if (editingId === null) {
        await vehicleFeeService.create(payload);
      } else {
        await vehicleFeeService.update(editingId, payload);
      }
      setEditingId(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onQueryByVehicle() {
    setError(null);
    try {
      const vehicleId = Number(queryForm.vehicleId);
      const result = queryForm.monthYear.trim()
        ? await vehicleFeeService.listByVehicleAndMonth(vehicleId, queryForm.monthYear.trim(), 0, 20)
        : await vehicleFeeService.listByVehicle(vehicleId, 0, 20);
      setItems(result.content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Vehicle Fees</h1>
      {error && <div className="error-box">{error}</div>}
      <div className="panel">
        <h2>{editingId === null ? 'Create fee' : 'Edit fee'}</h2>
        <form className="form-grid" onSubmit={onSubmit}>
          <Field label="Vehicle">
            <select value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: Number(e.target.value) })} required>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </select>
          </Field>
          <Field label="Month (yyyy-MM)">
            <input placeholder="2026-12" value={form.monthYear} onChange={(e) => setForm({ ...form, monthYear: e.target.value })} />
          </Field>
          <Field label="Ticket type">
            <select value={form.ticketType} onChange={(e) => setForm({ ...form, ticketType: e.target.value })}>
              <option value="MONTHLY">MONTHLY</option>
              <option value="DAILY">DAILY</option>
            </select>
          </Field>
          <Field label="Day (for daily)">
            <input type="date" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} />
          </Field>
          <button className="btn" type="submit">{editingId === null ? 'Create fee' : 'Save changes'}</button>
          {editingId !== null && (
            <button className="btn secondary" type="button" onClick={() => setEditingId(null)}>Cancel</button>
          )}
        </form>
      </div>
      <div className="panel">
        <div className="form-grid">
          <Field label="Query vehicle">
            <select value={queryForm.vehicleId} onChange={(e) => setQueryForm({ ...queryForm, vehicleId: Number(e.target.value) })}>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </select>
          </Field>
          <Field label="Query month (yyyy-MM)">
            <input placeholder="2026-12" value={queryForm.monthYear} onChange={(e) => setQueryForm({ ...queryForm, monthYear: e.target.value })} />
          </Field>
          <button className="btn" type="button" onClick={() => void onQueryByVehicle()}>Search by vehicle</button>
          <button className="btn secondary" type="button" onClick={() => void reload()}>Show all</button>
        </div>
        <ResourceTable
          columns={[
            { key: 'vehicleId', label: 'Vehicle ID' },
            { key: 'monthYear', label: 'Month' },
            { key: 'ticketType', label: 'Ticket' },
            { key: 'amount', label: 'Amount' },
            { key: 'validFrom', label: 'Valid from' },
            { key: 'validTo', label: 'Valid to' },
            { key: 'isPaid', label: 'Paid', render: (r) => (r.isPaid ? 'Yes' : 'No') },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({
              vehicleId: row.vehicleId, monthYear: row.monthYear ?? '',
              ticketType: row.ticketType ?? 'MONTHLY', day: row.day ?? '',
            });
          }}
          onDelete={async (row) => {
            try {
              await vehicleFeeService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => (
            <>
              {!row.isPaid && (
                <button
                  type="button" className="btn small"
                  onClick={() => vehicleFeeService.markPaid(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
                >
                  Mark paid
                </button>
              )}
              {row.ticketType === 'MONTHLY' && (
                <button
                  type="button" className="btn small secondary"
                  onClick={() => vehicleFeeService.renew(row.id).then(reload).catch((err) => setError(errorMessage(err)))}
                >
                  Renew
                </button>
              )}
            </>
          )}
        />
      </div>
    </div>
  );
}
