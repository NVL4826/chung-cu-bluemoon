import { useCallback, useEffect, useState } from 'react';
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
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Dropdown, Flex, Input, Typography, Tabs, Modal, Form } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';
type VehicleActionMode = 'verify' | 'stop' | 'cancel';
type ResidentActionMode = 'cancel' | 'stop';

/** UC047/048 kênh cư dân: payload chờ xác nhận sau cảnh báo biển lịch sử. */
type ResidentPending =
  | { mode: 'register'; request: ResidentVehicleRegisterRequest }
  | { mode: 'update'; id: number; request: VehicleRequest };

export default function VehiclePage() {
  const { t } = useLocale();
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
  const [formOpen, setFormOpen] = useState(false);
  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
  const detailRow = detailVehicle ? (items.find((v) => v.id === detailVehicle.id) ?? detailVehicle) : null;

  const moreMenuItems = (actions: { key: string; label: string; danger?: boolean }[]): MenuProps['items'] =>
    actions.map((a) => ({ key: a.key, label: a.label, danger: a.danger }));

  function viewVehicle(row: Vehicle) {
    setDetailVehicle(row);
  }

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
      setFormOpen(false);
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

  async function saveVehicle() {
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
      setFormOpen(false);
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

  async function saveResident() {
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
    setFormOpen(true);
  }

  function openResidentCreate() {
    setResidentEditingId(null);
    setResidentEditingVersion(undefined);
    setResidentForm((current) => ({ householdId: current.householdId, licensePlate: '', type: 'MOTORBIKE' }));
    setFormOpen(true);
  }

  function closeResidentForm() {
    setResidentEditingId(null);
    setResidentEditingVersion(undefined);
    setFormOpen(false);
  }

  async function submitResidentAction() {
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

  async function onResidentAssignSlot() {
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
    setFormOpen(true);
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setForm((current) => ({
      householdId: current.householdId, licensePlate: '', type: 'MOTORBIKE', registeredDate: '', parkingSlotId: null,
    }));
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingVersion(undefined);
    setFormOpen(false);
  }

  async function submitVehicleAction() {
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

  async function onAssignSlot() {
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

  // UX-4 (Mẫu B): chi tiết xe ngay trong trang — Tổng quan · Bãi đỗ · Danger zone.
  function vehicleDetail() {
    if (!detailRow) return null;
    const row = detailRow;
    return (
      <Card style={{ marginBottom: 18 }}>
        <Typography.Title level={2} style={{ marginTop: 0 }}>Vehicle {row.licensePlate}</Typography.Title>
        <Tabs
          items={[
            {
              key: 'overview', label: 'Overview',
              children: (
                <Descriptions
                  bordered
                  column={1}
                  size="small"
                  items={[
                    { key: 'plate', label: 'License plate', children: row.licensePlate },
                    { key: 'type', label: 'Type', children: row.type },
                    { key: 'householdId', label: 'Household ID', children: row.householdId },
                    { key: 'apartment', label: 'Apartment', children: row.apartmentNumber ?? '—' },
                    { key: 'head', label: 'Head of household', children: row.householdHeadName ?? '—' },
                    { key: 'registered', label: 'Registered', children: row.registeredDate ?? '—' },
                    { key: 'status', label: 'Status', children: row.status ?? '—' },
                    { key: 'slot', label: 'Parking slot', children: row.parkingSlotCode ?? (row.parkingSlotId ? `#${row.parkingSlotId}` : 'No slot') },
                    ...(residentMode ? [] : [{ key: 'active', label: 'Active', children: row.isActive ? 'Yes' : 'No' }]),
                  ]}
                />
              ),
            },
            {
              key: 'parking', label: 'Parking slot',
              children: (
                <>
                  <Typography.Text type='secondary'>
                    {row.parkingSlotCode ? `Current slot: ${row.parkingSlotCode}` : 'No parking slot assigned.'}
                  </Typography.Text>
                  <div style={{ marginTop: 12 }}>
                    {row.parkingSlotId ? (
                      <Button onClick={() => void (residentMode ? onResidentUnassignSlot(row) : onUnassignSlot(row))} htmlType='button' size='small'>
                        Release parking slot
                      </Button>
                    ) : (
                      <Button
                        onClick={() => (residentMode
                          ? setResidentAssignTarget({ vehicle: row, slotId: '' })
                          : setAssignTarget({ vehicle: row, slotId: 0 }))}
                        htmlType='button'
                        size='small'
                        type='primary'
                      >
                        Assign parking slot
                      </Button>
                    )}
                  </div>
                </>
              ),
            },
            {
              key: 'danger', label: 'Danger zone',
              children: residentMode ? (
                <>
                  {row.status === 'PENDING_VERIFICATION' && (
                    <Button onClick={() => setResidentAction({ mode: 'cancel', vehicle: row, reason: '' })} htmlType='button' danger>
                      Cancel my registration
                    </Button>
                  )}
                  {row.status === 'SENDING' && (
                    <Button onClick={() => setResidentAction({ mode: 'stop', vehicle: row, reason: '' })} htmlType='button' danger>
                      Stop sending
                    </Button>
                  )}
                  {row.status !== 'PENDING_VERIFICATION' && row.status !== 'SENDING' && (
                    <Typography.Text type='secondary'>No actions available for this vehicle.</Typography.Text>
                  )}
                </>
              ) : (
                <>
                  {row.status === 'SENDING' && (
                    <>
                      <Button onClick={() => setVehicleAction({ mode: 'stop', vehicle: row, decision: 'approved', reason: '' })} htmlType='button' danger>
                        Stop sending
                      </Button>{' '}
                      <Button onClick={() => setVehicleAction({ mode: 'cancel', vehicle: row, decision: 'approved', reason: '' })} htmlType='button' danger>
                        Cancel registration
                      </Button>
                    </>
                  )}
                  {row.status !== 'SENDING' && (
                    <Typography.Text type='secondary'>No actions available for this vehicle.</Typography.Text>
                  )}
                </>
              ),
            },
          ]}
        />
      </Card>
    );
  }

  if (residentMode) {
    return (
      <div>
        <PageHeader
          title="My household vehicles"
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={openResidentCreate}>
              New vehicle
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
        {plateWarning && (
          <Alert
            role="alert"
            type='error'
            showIcon
            style={{
              marginBottom: 14
            }}
            title={<><p>{plateWarning}</p><Button onClick={onConfirmPlateWarning} htmlType='button' type='primary'>
                Continue with this plate
              </Button>{' '}<Button
                onClick={() => { setPlateWarning(null); setResidentPending(null); }}
                htmlType='button'>
                Cancel
              </Button></>}></Alert>
        )}
        <Drawer
          title={residentEditingId === null ? 'Register my vehicle' : 'Edit my pending vehicle'}
          placement="right"
          open={formOpen}
          onClose={closeResidentForm}
          destroyOnHidden
          footer={
            <Flex justify="space-between">
              <Button onClick={closeResidentForm} htmlType='button'>Cancel</Button>
              <Button type='primary' onClick={() => void saveResident()}>{residentEditingId === null ? 'Register my vehicle' : 'Save my vehicle'}</Button>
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
          <Form layout="vertical" onFinish={() => void saveResident()} style={{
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
          </Form>
        </Drawer>

        {residentAction && (
          <Modal
            open
            title={<>{residentAction.mode === 'cancel' && `Cancel registration — ${residentAction.vehicle.licensePlate}`}{residentAction.mode === 'stop' && `Stop sending — ${residentAction.vehicle.licensePlate}`}</>}
            onCancel={() => setResidentAction(null)}
            footer={null}
            destroyOnHidden>

            <Form name="submitResidentAction" layout="vertical" onFinish={() => void submitResidentAction()} style={{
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
            </Form>
          </Modal>
        )}

        {residentAssignTarget && (
          <Modal
            open
            title={<>Assign parking slot — {residentAssignTarget.vehicle.licensePlate}</>}
            onCancel={() => setResidentAssignTarget(null)}
            footer={null}
            destroyOnHidden>

            <Typography.Text type='secondary'>
              Parking slot list is managed by the board; enter the slot ID given to your household.
            </Typography.Text>
            <Form name="onResidentAssignSlot" layout="vertical" onFinish={() => void onResidentAssignSlot()} style={{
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
            </Form>
          </Modal>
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
        </Card>
        <Card style={{
          marginBottom: 18
        }}>
          <ResourceTable
            columns={[
              { key: 'licensePlate', label: 'Plate' },
              { key: 'type', label: 'Type' },
              { key: 'registeredDate', label: 'Registered' },
              { key: 'status', label: 'Status' },
              { key: 'parkingSlotCode', label: 'Parking slot', render: (r) => r.parkingSlotCode ?? '' },
            ]}
            rows={items}
            extraActions={(row) => {
              const menuActions: { key: string; label: string; danger?: boolean }[] = [];
              if (row.status === 'PENDING_VERIFICATION') {
                menuActions.push({ key: 'cancel', label: 'Cancel my registration', danger: true });
              }
              if (row.status === 'SENDING') {
                menuActions.push({ key: 'stop', label: 'Stop sending', danger: true });
                if (row.parkingSlotId) menuActions.push({ key: 'release-slot', label: 'Release parking slot' });
                else menuActions.push({ key: 'assign-slot', label: 'Assign parking slot' });
              }
              return (
                <>
                  {row.status === 'PENDING_VERIFICATION' && (
                    <Button onClick={() => startResidentEdit(row)} htmlType='button' size='small' type='primary'>
                      Edit my vehicle
                    </Button>
                  )}
                  <Button onClick={() => viewVehicle(row)} htmlType='button' size='small'>View</Button>
                  {menuActions.length > 0 && (
                    <Dropdown
                      menu={{
                        items: moreMenuItems(menuActions),
                        onClick: ({ key }) => {
                          if (key === 'cancel') setResidentAction({ mode: 'cancel', vehicle: row, reason: '' });
                          else if (key === 'stop') setResidentAction({ mode: 'stop', vehicle: row, reason: '' });
                          else if (key === 'assign-slot') setResidentAssignTarget({ vehicle: row, slotId: '' });
                          else if (key === 'release-slot') void onResidentUnassignSlot(row);
                        },
                      }}
                      trigger={['click']}
                    >
                      <Button size='small' htmlType='button'>{t.common.moreActions} <DownOutlined /></Button>
                    </Dropdown>
                  )}
                </>
              );
            }}
          />
        </Card>
        {vehicleDetail()}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Vehicles"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            New vehicle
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
      {plateWarning && (
        <Alert
          role="alert"
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={<><p>{plateWarning}</p><Button onClick={onConfirmPlateWarning} htmlType='button' type='primary'>
              Continue with this plate
            </Button>{' '}<Button
              onClick={() => { setPlateWarning(null); setPendingPlateConfirm(null); }}
              htmlType='button'>
              Cancel
            </Button></>}></Alert>
      )}
      <Drawer
        title={editingId === null ? 'Register vehicle' : 'Edit vehicle'}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>Cancel</Button>
            <Button type='primary' onClick={() => void saveVehicle()}>{editingId === null ? 'Create' : 'Save changes'}</Button>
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
        <Form layout="vertical" onFinish={() => void saveVehicle()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>Vehicle</Divider>
          <Field label="Household">
            <AppSelect value={form.householdId || undefined} placeholder="Select household" onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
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
            <AppDatePicker value={form.registeredDate ?? ''} onChange={(e) => setForm({ ...form, registeredDate: e.target.value })} />
          </Field>
          <Field label="Parking slot (optional)">
            <AppSelect value={form.parkingSlotId ?? ''} onChange={(e) => setForm({ ...form, parkingSlotId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">No slot</option>
              {slots.map((s) => <option key={s.id} value={s.id}>{s.code}{s.description ? ` - ${s.description}` : ''}</option>)}
            </AppSelect>
          </Field>
        </Form>
      </Drawer>

      {vehicleAction && (
        <Modal
          open
          title={<>{vehicleAction.mode === 'verify' && `Verify vehicle — ${vehicleAction.vehicle.licensePlate}`}{vehicleAction.mode === 'stop' && `Stop sending — ${vehicleAction.vehicle.licensePlate}`}{vehicleAction.mode === 'cancel' && `Cancel registration — ${vehicleAction.vehicle.licensePlate}`}</>}
          onCancel={() => setVehicleAction(null)}
          footer={null}
          destroyOnHidden>

          <Form name="submitVehicleAction" layout="vertical" onFinish={() => void submitVehicleAction()} style={{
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
          </Form>
        </Modal>
      )}

      {assignTarget && (
        <Modal
          open
          title={<>Assign parking slot — {assignTarget.vehicle.licensePlate}</>}
          onCancel={() => setAssignTarget(null)}
          footer={null}
          destroyOnHidden>

          <Form name="onAssignSlot" layout="vertical" onFinish={() => void onAssignSlot()} style={{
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
          </Form>
        </Modal>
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
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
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
          extraActions={(row) => {
            const menuActions: { key: string; label: string; danger?: boolean }[] = [];
            if (row.status === 'SENDING') {
              menuActions.push(
                { key: 'stop', label: 'Stop sending', danger: true },
                { key: 'cancel', label: 'Cancel registration', danger: true },
              );
              if (row.parkingSlotId) menuActions.push({ key: 'release-slot', label: 'Release parking slot' });
              else menuActions.push({ key: 'assign-slot', label: 'Assign parking slot' });
            }
            return (
              <>
                {(!row.status || row.status === 'PENDING_VERIFICATION' || row.status === 'SENDING') && (
                  <Button onClick={() => startEdit(row)} htmlType='button' size='small' type='primary'>Edit</Button>
                )}
                <Button onClick={() => viewVehicle(row)} htmlType='button' size='small'>View</Button>
                {row.status === 'PENDING_VERIFICATION' && (
                  <Button
                    onClick={() => setVehicleAction({ mode: 'verify', vehicle: row, decision: 'approved', reason: '' })}
                    htmlType='button'
                    size='small'
                    type='primary'>
                    Verify
                  </Button>
                )}
                {menuActions.length > 0 && (
                  <Dropdown
                    menu={{
                      items: moreMenuItems(menuActions),
                      onClick: ({ key }) => {
                        if (key === 'stop') setVehicleAction({ mode: 'stop', vehicle: row, decision: 'approved', reason: '' });
                        else if (key === 'cancel') setVehicleAction({ mode: 'cancel', vehicle: row, decision: 'approved', reason: '' });
                        else if (key === 'assign-slot') setAssignTarget({ vehicle: row, slotId: 0 });
                        else if (key === 'release-slot') void onUnassignSlot(row);
                      },
                    }}
                    trigger={['click']}
                  >
                    <Button size='small' htmlType='button'>{t.common.moreActions} <DownOutlined /></Button>
                  </Dropdown>
                )}
              </>
            );
          }}
        />
      </Card>
      {vehicleDetail()}
    </div>
  );
}
