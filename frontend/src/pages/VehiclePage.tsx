import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';

import {
  parkingSlotService, vehicleService,
  type ResidentVehicleRegisterRequest, type VehicleRequest,
} from '../services/vehicle.service';

import { householdService } from '../services/household.service';
import { errorMessage, isConflict } from '../services/api';
import type { Household, ParkingSlot, Vehicle } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import { Alert, Button, Card, Input, Typography } from 'antd';
type VehicleActionMode = 'verify' | 'stop' | 'cancel';
type ResidentActionMode = 'cancel' | 'stop';

/** UC047/048 kênh cư dân: payload chờ xác nhận sau cảnh báo biển lịch sử. */
type ResidentPending =
  | { mode: 'register'; request: ResidentVehicleRegisterRequest }
  | { mode: 'update'; id: number; request: VehicleRequest };

export default function VehiclePage() {
  // FE-6: vai trò lấy từ AuthContext dùng chung (ADMIN quản trị, còn lại kênh cư dân hộ mình).
  const { isAdmin } = useAuth();
  const residentMode = !isAdmin;
  const [items, setItems] = useState<Vehicle[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const [plateWarning, setPlateWarning] = useState<string | null>(null);
  const [plateKeyword, setPlateKeyword] = useState('');
  const [residentForm, setResidentForm] = useState<{
    householdId: number; licensePlate: string; type: VehicleRequest['type'];
  }>({ householdId: 0, licensePlate: '', type: 'MOTORBIKE' });
  const [residentEditingId, setResidentEditingId] = useState<number | null>(null);
  const [residentEditingVersion, setResidentEditingVersion] = useState<number | undefined>(undefined);
  const [residentPending, setResidentPending] = useState<ResidentPending | null>(null);
  const [residentAction, setResidentAction] = useState<{
    mode: ResidentActionMode; vehicle: Vehicle; reason: string;
  } | null>(null);
  const [residentAssignTarget, setResidentAssignTarget] = useState<{ vehicle: Vehicle; slotId: string } | null>(null);
  const [pendingPlateConfirm, setPendingPlateConfirm] = useState<VehicleRequest | null>(null);
  const [form, setForm] = useState<VehicleRequest>({
    householdId: 0, licensePlate: '', type: 'MOTORBIKE', registeredDate: '', parkingSlotId: null,
  });

  const [filterForm, setFilterForm] = useState({
    status: '', type: '', plate: '', apartmentNumber: '', headName: '',
  });
  const [appliedFilters, setAppliedFilters] = useState<{
    status?: string; type?: string; plate?: string; apartmentNumber?: string; headName?: string;
  }>({});

  const [vehicleAction, setVehicleAction] = useState<{
    mode: VehicleActionMode; vehicle: Vehicle; decision: 'approved' | 'rejected'; reason: string;
  } | null>(null);
  const [assignTarget, setAssignTarget] = useState<{ vehicle: Vehicle; slotId: number } | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    if (residentMode) {
      try {
        const mine = await vehicleService.searchMine(plateKeyword.trim() ? { plate: plateKeyword.trim() } : undefined);
        setItems(mine);
        // Hộ của tài khoản suy từ xe hộ mình đã có (backend không có endpoint đọc hộ riêng).
        setResidentForm((current) => (current.householdId === 0 && mine[0]
          ? { ...current, householdId: mine[0].householdId }
          : current));
      } catch (err) {
        setError(errorMessage(err));
      }
      return;
    }
    try {
      const [vehicles, households, freeSlots] = await Promise.all([
        vehicleService.search(appliedFilters),
        householdService.listAll(),
        parkingSlotService.listFree().catch(() => [] as ParkingSlot[]),
      ]);
      setItems(vehicles);
      setHouseholds(households);
      setSlots(freeSlots);
      setForm((current) => (current.householdId === 0 && households[0]
        ? { ...current, householdId: households[0].id }
        : current));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [residentMode, plateKeyword, appliedFilters]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function applyFilters() {
    setAppliedFilters({
      ...(filterForm.status ? { status: filterForm.status } : {}),
      ...(filterForm.type ? { type: filterForm.type } : {}),
      ...(filterForm.plate.trim() ? { plate: filterForm.plate.trim() } : {}),
      ...(filterForm.apartmentNumber.trim() ? { apartmentNumber: filterForm.apartmentNumber.trim() } : {}),
      ...(filterForm.headName.trim() ? { headName: filterForm.headName.trim() } : {}),
    });
  }

  async function submitPayload(payload: VehicleRequest): Promise<boolean> {
    setError(null);
    try {
      if (editingId === null) {
        await vehicleService.create(payload);
      } else {
        await vehicleService.update(editingId, payload);
      }
      setEditingId(null);
      setEditingVersion(undefined);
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
        // FE-6: xung đột 409 — tự tải lại danh sách để thấy trạng thái mới nhất.
        if (isConflict(err)) await reload();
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
      version: editingId !== null ? editingVersion : undefined,
    };
    await submitPayload(payload);
  }

  async function onConfirmPlateWarning() {
    if (residentPending) {
      const pending = residentPending;
      setResidentPending(null);
      setPlateWarning(null);
      await submitResidentPending(
        pending.mode === 'register'
          ? { ...pending, request: { ...pending.request, confirmPlateHistory: true } }
          : { ...pending, request: { ...pending.request, confirmPlateHistory: true } },
      );
      return;
    }
    if (pendingPlateConfirm) {
      await submitPayload({ ...pendingPlateConfirm, confirmPlateHistory: true });
    }
  }

  async function submitResidentPending(pending: ResidentPending): Promise<boolean> {
    setError(null);
    try {
      if (pending.mode === 'register') {
        await vehicleService.registerByResident(pending.request);
      } else {
        await vehicleService.residentUpdate(pending.id, pending.request);
      }
      setResidentEditingId(null);
      setResidentEditingVersion(undefined);
      setResidentForm((current) => ({ ...current, licensePlate: '' }));
      setPlateWarning(null);
      setResidentPending(null);
      setSuccess('Your vehicle was saved.');
      await reload();
      return true;
    } catch (err) {
      const message = errorMessage(err);
      if (message.includes('PLATE_HISTORY_WARNING')) {
        setPlateWarning(message);
        setResidentPending(pending);
      } else {
        setError(message);
        if (isConflict(err)) await reload();
      }
      return false;
    }
  }

  async function onResidentSubmit(event: FormEvent) {
    event.preventDefault();
    if (residentEditingId === null) {
      await submitResidentPending({
        mode: 'register',
        request: {
          householdId: residentForm.householdId,
          licensePlate: residentForm.licensePlate,
          type: residentForm.type,
        },
      });
    } else {
      await submitResidentPending({
        mode: 'update',
        id: residentEditingId,
        request: {
          householdId: residentForm.householdId,
          licensePlate: residentForm.licensePlate,
          type: residentForm.type,
          version: residentEditingVersion,
        },
      });
    }
  }

  function startResidentEdit(row: Vehicle) {
    setResidentEditingId(row.id);
    setResidentEditingVersion(row.version);
    setResidentForm({
      householdId: row.householdId, licensePlate: row.licensePlate, type: row.type,
    });
  }

  async function submitResidentAction(event: FormEvent) {
    event.preventDefault();
    if (!residentAction) return;
    setError(null);
    setSuccess(null);
    try {
      const payload = { reason: residentAction.reason ? residentAction.reason : undefined };
      if (residentAction.mode === 'cancel') {
        await vehicleService.residentCancel(residentAction.vehicle.id, payload);
        setSuccess('Vehicle registration cancelled.');
      } else {
        await vehicleService.residentStopSending(residentAction.vehicle.id, payload);
        setSuccess('Vehicle sending stopped.');
      }
      setResidentAction(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
      if (isConflict(err)) await reload();
    }
  }

  async function onResidentAssignSlot(event: FormEvent) {
    event.preventDefault();
    if (!residentAssignTarget) return;
    setError(null);
    setSuccess(null);
    try {
      await vehicleService.residentAssignSlot(
        residentAssignTarget.vehicle.id, Number(residentAssignTarget.slotId),
      );
      setSuccess('Parking slot assigned.');
      setResidentAssignTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onResidentUnassignSlot(vehicle: Vehicle) {
    setError(null);
    setSuccess(null);
    try {
      await vehicleService.residentUnassignSlot(vehicle.id);
      setSuccess('Parking slot released.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function startEdit(row: Vehicle) {
    setEditingId(row.id);
    setEditingVersion(row.version);
    setForm({
      householdId: row.householdId, licensePlate: row.licensePlate, type: row.type,
      registeredDate: row.registeredDate ?? '', parkingSlotId: row.parkingSlotId ?? null,
    });
  }

  async function submitVehicleAction(event: FormEvent) {
    event.preventDefault();
    if (!vehicleAction) return;
    setError(null);
    setSuccess(null);
    try {
      const { vehicle, mode, decision, reason } = vehicleAction;
      const payload = { reason: reason ? reason : undefined };
      if (mode === 'verify') {
        await vehicleService.verify(vehicle.id, { approved: decision === 'approved', ...payload });
        setSuccess('Vehicle verification recorded.');
      } else if (mode === 'stop') {
        await vehicleService.stopSending(vehicle.id, payload);
        setSuccess('Vehicle sending stopped.');
      } else {
        await vehicleService.cancelRegistration(vehicle.id, payload);
        setSuccess('Vehicle registration cancelled.');
      }
      setVehicleAction(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onUnassignSlot(vehicle: Vehicle) {
    setError(null);
    setSuccess(null);
    try {
      await vehicleService.unassignSlot(vehicle.id);
      setSuccess('Parking slot released.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onAssignSlot(event: FormEvent) {
    event.preventDefault();
    if (!assignTarget) return;
    setError(null);
    setSuccess(null);
    try {
      await vehicleService.assignSlot(assignTarget.vehicle.id, assignTarget.slotId);
      setSuccess('Parking slot assigned.');
      setAssignTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (residentMode) {
    return (
      <div>
        <Typography.Title
          level={1}
          style={{
            marginTop: 0,
            marginBottom: 16
          }}>My household vehicles</Typography.Title>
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
        {plateWarning && (
          <Alert
            role="alert"
            type='error'
            showIcon
            style={{
              marginBottom: 14
            }}
            message={<><p>{plateWarning}</p><Button onClick={onConfirmPlateWarning} htmlType='button' type='primary'>
                Continue with this plate
              </Button>{' '}<Button
                onClick={() => { setPlateWarning(null); setResidentPending(null); }}
                htmlType='button'>
                Cancel
              </Button></>}></Alert>
        )}
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{residentEditingId === null ? 'Register my vehicle' : 'Edit my pending vehicle'}</Typography.Title>
          <form onSubmit={onResidentSubmit} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Household ID">
              <Input
                type="number" value={residentForm.householdId || ''}
                onChange={(e) => setResidentForm({ ...residentForm, householdId: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="License plate">
              <Input
                value={residentForm.licensePlate}
                onChange={(e) => setResidentForm({ ...residentForm, licensePlate: e.target.value })}
                required
              />
            </Field>
            <Field label="Type">
              <AppSelect
                value={residentForm.type}
                onChange={(e) => setResidentForm({ ...residentForm, type: e.target.value as VehicleRequest['type'] })}
              >
                {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </AppSelect>
            </Field>
            <Button htmlType='submit' type='primary'>
              {residentEditingId === null ? 'Register my vehicle' : 'Save my vehicle'}
            </Button>
            {residentEditingId !== null && (
              <Button
                onClick={() => { setResidentEditingId(null); setResidentEditingVersion(undefined); }}
                htmlType='button'>
                Cancel edit
              </Button>
            )}
          </form>
        </Card>

        {residentAction && (
          <Card style={{
            marginBottom: 18
          }}>
            <Typography.Title
              level={2}
              style={{
                marginTop: 0
              }}>
              {residentAction.mode === 'cancel' && `Cancel registration — ${residentAction.vehicle.licensePlate}`}
              {residentAction.mode === 'stop' && `Stop sending — ${residentAction.vehicle.licensePlate}`}
            </Typography.Title>
            <form onSubmit={submitResidentAction} style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}>
              {residentAction.mode === 'cancel' ? (
                <Field label="Cancellation reason">
                  <Input maxLength={500} value={residentAction.reason} onChange={(e) => setResidentAction({ ...residentAction, reason: e.target.value })} />
                </Field>
              ) : (
                <Field label="Stop reason">
                  <Input maxLength={500} value={residentAction.reason} onChange={(e) => setResidentAction({ ...residentAction, reason: e.target.value })} />
                </Field>
              )}
              <Button htmlType='submit' type='primary'>
                {residentAction.mode === 'cancel' ? 'Confirm cancellation' : 'Confirm stop sending'}
              </Button>
              <Button onClick={() => setResidentAction(null)} htmlType='button'>Cancel</Button>
            </form>
          </Card>
        )}

        {residentAssignTarget && (
          <Card style={{
            marginBottom: 18
          }}>
            <Typography.Title
              level={2}
              style={{
                marginTop: 0
              }}>Assign parking slot — {residentAssignTarget.vehicle.licensePlate}</Typography.Title>
            <Typography.Text type='secondary'>
              Parking slot list is managed by the board; enter the slot ID given to your household.
            </Typography.Text>
            <form onSubmit={onResidentAssignSlot} style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}>
              <Field label="Parking slot ID">
                <Input
                  type="number" value={residentAssignTarget.slotId}
                  onChange={(e) => setResidentAssignTarget({ ...residentAssignTarget, slotId: e.target.value })}
                  required
                />
              </Field>
              <Button htmlType='submit' type='primary'>Confirm assign slot</Button>
              <Button onClick={() => setResidentAssignTarget(null)} htmlType='button'>Cancel</Button>
            </form>
          </Card>
        )}

        <Card style={{
          marginBottom: 18
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Search by plate">
              <Input value={plateKeyword} onChange={(e) => setPlateKeyword(e.target.value)} placeholder="Plate keyword" />
            </Field>
            <Button onClick={() => void reload()} htmlType='button' type='primary'>Search</Button>
          </div>
          <ResourceTable
            columns={[
              { key: 'licensePlate', label: 'Plate' },
              { key: 'type', label: 'Type' },
              { key: 'registeredDate', label: 'Registered' },
              { key: 'status', label: 'Status' },
              { key: 'parkingSlotCode', label: 'Parking slot', render: (r) => r.parkingSlotCode ?? '' },
            ]}
            rows={items}
            extraActions={(row) => (
              <>
                {row.status === 'PENDING_VERIFICATION' && (
                  <>
                    <Button
                      onClick={() => startResidentEdit(row)}
                      htmlType='button'
                      size='small'
                      type='primary'>
                      Edit my vehicle
                    </Button>
                    <Button
                      onClick={() => setResidentAction({ mode: 'cancel', vehicle: row, reason: '' })}
                      htmlType='button'
                      size='small'
                      danger>
                      Cancel my registration
                    </Button>
                  </>
                )}
                {row.status === 'SENDING' && (
                  <>
                    <Button
                      onClick={() => setResidentAction({ mode: 'stop', vehicle: row, reason: '' })}
                      htmlType='button'
                      size='small'
                      danger>
                      Stop sending
                    </Button>
                    {row.parkingSlotId ? (
                      <Button onClick={() => void onResidentUnassignSlot(row)} htmlType='button' size='small'>
                        Release parking slot
                      </Button>
                    ) : (
                      <Button
                        onClick={() => setResidentAssignTarget({ vehicle: row, slotId: '' })} htmlType='button'
                        size='small'
                      >
                        Assign parking slot
                      </Button>
                    )}
                  </>
                )}
              </>
            )}
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Vehicles</Typography.Title>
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
      {plateWarning && (
        <Alert
          role="alert"
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          message={<><p>{plateWarning}</p><Button onClick={onConfirmPlateWarning} htmlType='button' type='primary'>
              Continue with this plate
            </Button>{' '}<Button
              onClick={() => { setPlateWarning(null); setPendingPlateConfirm(null); }}
              htmlType='button'>
              Cancel
            </Button></>}></Alert>
      )}
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{editingId === null ? 'Register vehicle' : 'Edit vehicle'}</Typography.Title>
        <form onSubmit={onSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Household">
            <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="License plate">
            <Input value={form.licensePlate} onChange={(e) => setForm({ ...form, licensePlate: e.target.value })} required />
          </Field>
          <Field label="Type">
            <AppSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as VehicleRequest['type'] })}>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Registered date">
            <Input type="date" value={form.registeredDate ?? ''} onChange={(e) => setForm({ ...form, registeredDate: e.target.value })} />
          </Field>
          <Field label="Parking slot (optional)">
            <AppSelect value={form.parkingSlotId ?? ''} onChange={(e) => setForm({ ...form, parkingSlotId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">No slot</option>
              {slots.map((s) => <option key={s.id} value={s.id}>{s.code}{s.description ? ` - ${s.description}` : ''}</option>)}
            </AppSelect>
          </Field>
          <Button htmlType='submit' type='primary'>{editingId === null ? 'Create' : 'Save changes'}</Button>
        </form>
      </Card>

      {vehicleAction && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>
            {vehicleAction.mode === 'verify' && `Verify vehicle — ${vehicleAction.vehicle.licensePlate}`}
            {vehicleAction.mode === 'stop' && `Stop sending — ${vehicleAction.vehicle.licensePlate}`}
            {vehicleAction.mode === 'cancel' && `Cancel registration — ${vehicleAction.vehicle.licensePlate}`}
          </Typography.Title>
          <form onSubmit={submitVehicleAction} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            {vehicleAction.mode === 'verify' && (
              <Field label="Verification decision">
                <AppSelect
                  value={vehicleAction.decision}
                  onChange={(e) => setVehicleAction({ ...vehicleAction, decision: e.target.value as 'approved' | 'rejected' })}
                >
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </AppSelect>
              </Field>
            )}
            {vehicleAction.mode === 'verify' && (
              <Field label="Verification reason">
                <Input maxLength={500} value={vehicleAction.reason} onChange={(e) => setVehicleAction({ ...vehicleAction, reason: e.target.value })} />
              </Field>
            )}
            {vehicleAction.mode === 'stop' && (
              <Field label="Stop reason">
                <Input maxLength={500} value={vehicleAction.reason} onChange={(e) => setVehicleAction({ ...vehicleAction, reason: e.target.value })} />
              </Field>
            )}
            {vehicleAction.mode === 'cancel' && (
              <Field label="Cancellation reason">
                <Input maxLength={500} value={vehicleAction.reason} onChange={(e) => setVehicleAction({ ...vehicleAction, reason: e.target.value })} required />
              </Field>
            )}
            <Button htmlType='submit' type='primary'>
              {vehicleAction.mode === 'verify' && 'Confirm verification'}
              {vehicleAction.mode === 'stop' && 'Confirm stop sending'}
              {vehicleAction.mode === 'cancel' && 'Confirm cancellation'}
            </Button>
            <Button onClick={() => setVehicleAction(null)} htmlType='button'>Cancel</Button>
          </form>
        </Card>
      )}

      {assignTarget && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>Assign parking slot — {assignTarget.vehicle.licensePlate}</Typography.Title>
          <form onSubmit={onAssignSlot} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label="Parking slot">
              <AppSelect value={assignTarget.slotId} onChange={(e) => setAssignTarget({ ...assignTarget, slotId: Number(e.target.value) })} required>
                <option value={0}>Select free slot</option>
                {slots.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
              </AppSelect>
            </Field>
            <Button htmlType='submit' type='primary'>Confirm assign slot</Button>
            <Button onClick={() => setAssignTarget(null)} htmlType='button'>Cancel</Button>
          </form>
        </Card>
      )}

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Filter status">
            <AppSelect value={filterForm.status} onChange={(e) => setFilterForm({ ...filterForm, status: e.target.value })}>
              <option value="">All statuses</option>
              <option value="PENDING_VERIFICATION">Pending verification</option>
              <option value="SENDING">Sending</option>
              <option value="STOPPED">Stopped</option>
              <option value="CANCELLED">Cancelled</option>
            </AppSelect>
          </Field>
          <Field label="Filter type">
            <AppSelect value={filterForm.type} onChange={(e) => setFilterForm({ ...filterForm, type: e.target.value })}>
              <option value="">All types</option>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Field label="Filter by plate">
            <Input value={filterForm.plate} onChange={(e) => setFilterForm({ ...filterForm, plate: e.target.value })} />
          </Field>
          <Field label="Apartment number">
            <Input value={filterForm.apartmentNumber} onChange={(e) => setFilterForm({ ...filterForm, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Head name">
            <Input value={filterForm.headName} onChange={(e) => setFilterForm({ ...filterForm, headName: e.target.value })} />
          </Field>
          <Button onClick={applyFilters} htmlType='button' type='primary'>Search vehicles</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'licensePlate', label: 'Plate' },
            { key: 'type', label: 'Type' },
            { key: 'householdId', label: 'Household ID' },
            { key: 'apartmentNumber', label: 'Apartment', render: (r) => r.apartmentNumber ?? '' },
            { key: 'householdHeadName', label: 'Head of household', render: (r) => r.householdHeadName ?? '' },
            { key: 'registeredDate', label: 'Registered' },
            { key: 'status', label: 'Status', render: (r) => r.status ?? '' },
            { key: 'parkingSlotCode', label: 'Parking slot', render: (r) => r.parkingSlotCode ?? '' },
            { key: 'isActive', label: 'Active', render: (r) => (r.isActive ? 'Yes' : 'No') },
          ]}
          rows={items}
          extraActions={(row) => (
            <>
              {(!row.status || row.status === 'PENDING_VERIFICATION' || row.status === 'SENDING') && (
                <Button
                  onClick={() => startEdit(row)}
                  htmlType='button'
                  size='small'
                  type='primary'>Edit</Button>
              )}
              {row.status === 'PENDING_VERIFICATION' && (
                <Button
                  onClick={() => setVehicleAction({ mode: 'verify', vehicle: row, decision: 'approved', reason: '' })}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  Verify
                </Button>
              )}
              {row.status === 'SENDING' && (
                <>
                  <Button
                    onClick={() => setVehicleAction({ mode: 'stop', vehicle: row, decision: 'approved', reason: '' })}
                    htmlType='button'
                    size='small'
                    danger>
                    Stop sending
                  </Button>
                  <Button
                    onClick={() => setVehicleAction({ mode: 'cancel', vehicle: row, decision: 'approved', reason: '' })}
                    htmlType='button'
                    size='small'
                    danger>
                    Cancel registration
                  </Button>
                  {row.parkingSlotId ? (
                    <Button onClick={() => void onUnassignSlot(row)} htmlType='button' size='small'>
                      Release parking slot
                    </Button>
                  ) : (
                    <Button
                      onClick={() => setAssignTarget({ vehicle: row, slotId: 0 })} htmlType='button'
                      size='small'
                    >
                      Assign parking slot
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        />
      </Card>
    </div>
  );
}
