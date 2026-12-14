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
import { formatDateDmy } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Dropdown, Flex, Input, Typography, Tabs, Modal, Form } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';
function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 19) : '—';
}

type VehicleActionMode = 'verify' | 'stop' | 'cancel';
type ResidentActionMode = 'cancel' | 'stop';

/** UC047/048 kênh cư dân: payload chờ xác nhận sau cảnh báo biển lịch sử. */
type ResidentPending =
  | { mode: 'register'; request: ResidentVehicleRegisterRequest }
  | { mode: 'update'; id: number; request: VehicleRequest };

export default function VehiclePage() {
  const { t, locale } = useLocale();
  const V = t.pages.vehicles;
  const vehicleTypeLabel = (v: string): string =>
    (v === 'MOTORBIKE' ? V.typeMotorbike : v === 'CAR' ? V.typeCar : v);
  const vehicleStatusLabel = (v: string | null | undefined): string => {
    const map: Record<string, string> = {
      PENDING_VERIFICATION: V.statusPendingCode, SENDING: V.statusSendingCode,
      STOPPED: V.statusStoppedCode, CANCELLED: V.statusCancelledCode,
    };
    return v ? (map[v] ?? `${t.common.unknown} (${v})`) : '';
  };
  const statusChangedLabel = (v: string | null | undefined): string => {
    switch (v) {
      case 'PENDING_VERIFICATION': return V.statusChangedAtPending;
      case 'SENDING': return V.statusChangedAtSending;
      case 'STOPPED': return V.statusChangedAtStopped;
      case 'CANCELLED': return V.statusChangedAtCancelled;
      default: return t.common.date;
    }
  };
  function validatePlate(raw: string): boolean {
    const normalized = raw.trim().toUpperCase().replace(/[\s-]/g, '');
    return /^[A-Z0-9\s-]+$/.test(raw.trim()) && /^[A-Z0-9]+$/.test(normalized) && normalized.length <= 15;
  }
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
  const [editingStatus, setEditingStatus] = useState('');
  const [editingCurrentSlot, setEditingCurrentSlot] = useState<{ id: number; code: string } | null>(null);
  const [plateError, setPlateError] = useState<string | null>(null);
  const [residentPlateError, setResidentPlateError] = useState<string | null>(null);
  const [filterPlateError, setFilterPlateError] = useState<string | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<Vehicle | null>(null);
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [residentTypeFilter, setResidentTypeFilter] = useState('');
  const [residentStatusFilter, setResidentStatusFilter] = useState('');
  const [appliedResidentFilters, setAppliedResidentFilters] = useState<{ plate?: string; type?: string; status?: string }>({});
  const [residentHouseholdLabel, setResidentHouseholdLabel] = useState('');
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

  const moreMenuItems = (actions: { key: string; label: string; danger?: boolean; disabled?: boolean }[]): MenuProps['items'] =>
    actions.map((a) => ({ key: a.key, label: a.label, danger: a.danger, disabled: a.disabled }));

  function viewVehicle(row: Vehicle) {
    setDetailVehicle(row);
  }

  const reload = useCallback(async () => {
    setError(null);
  
  if (residentMode) {
      try {
        const [mine, freeSlots] = await Promise.all([
          vehicleService.searchMine(appliedResidentFilters),
          (async () => parkingSlotService.listFree())().catch(() => [] as ParkingSlot[]),
        ]);
        setItems(Array.isArray(mine) ? mine : []);
        setSlots(Array.isArray(freeSlots) ? freeSlots : []);
        if (Array.isArray(mine) && mine[0]) {
          setResidentForm((current) => (current.householdId === 0
            ? { ...current, householdId: mine[0].householdId }
            : current));
          setResidentHouseholdLabel([mine[0].apartmentNumber ?? '', mine[0].householdHeadName ?? ''].filter(Boolean).join(' · '));
        }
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
  }, [residentMode, appliedResidentFilters, appliedFilters]);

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

  function applyResidentFilters() {
    const plate = plateKeyword.trim();
    if (plate && !validatePlate(plate)) {
      setFilterPlateError(V.plateInvalid);
      return;
    }
    setFilterPlateError(null);
    setAppliedResidentFilters({
      ...(plate ? { plate } : {}),
      ...(residentTypeFilter ? { type: residentTypeFilter } : {}),
      ...(residentStatusFilter ? { status: residentStatusFilter } : {}),
    });
  }

  function clearResidentFilters() {
    setPlateKeyword('');
    setResidentTypeFilter('');
    setResidentStatusFilter('');
    setFilterPlateError(null);
    setAppliedResidentFilters({});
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
      setSuccess(V.adminSaved);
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
    if (!validatePlate(form.licensePlate)) {
      setPlateError(V.plateInvalid);
      return;
    }
    setPlateError(null);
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
      setSuccess(pending.mode === 'register' ? V.vehicleRegisteredPending : V.vehicleSavedPending);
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
    if (!validatePlate(residentForm.licensePlate)) {
      setResidentPlateError(V.plateInvalid);
      return;
    }
    setResidentPlateError(null);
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
        setSuccess(V.registrationCancelled);
      } else {
        await vehicleService.residentStopSending(residentAction.vehicle.id, payload);
        setSuccess(V.sendingStopped);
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
      setSuccess(V.slotAssigned);
      setResidentAssignTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function startEdit(row: Vehicle) {
    setEditingId(row.id);
    setEditingVersion(row.version);
    setEditingStatus(row.status ?? '');
    setEditingCurrentSlot(row.parkingSlotId ? { id: row.parkingSlotId, code: row.parkingSlotCode ?? '' } : null);
    setPlateError(null);
    setForm({
      householdId: row.householdId, licensePlate: row.licensePlate, type: row.type,
      registeredDate: row.registeredDate ?? '', parkingSlotId: row.parkingSlotId ?? null,
    });
    setFormOpen(true);
  }

  function openCreate() {
    setEditingId(null);
    setEditingVersion(undefined);
    setEditingStatus('');
    setEditingCurrentSlot(null);
    setPlateError(null);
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
        setSuccess(V.verificationRecorded);
      } else if (mode === 'stop') {
        await vehicleService.stopSending(vehicle.id, payload);
        setSuccess(V.sendingStopped);
      } else {
        await vehicleService.cancelRegistration(vehicle.id, payload);
        setSuccess(V.registrationCancelled);
      }
      setVehicleAction(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmReleaseSlot() {
    if (!releaseTarget) return;
    setReleaseBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (residentMode) await vehicleService.residentUnassignSlot(releaseTarget.id);
      else await vehicleService.unassignSlot(releaseTarget.id);
      setSuccess(V.slotReleased);
      setReleaseTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setReleaseBusy(false);
    }
  }

  async function onAssignSlot() {
    if (!assignTarget) return;
    setError(null);
    setSuccess(null);
    try {
      await vehicleService.assignSlot(assignTarget.vehicle.id, assignTarget.slotId);
      setSuccess(V.slotAssigned);
      setAssignTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const releaseModal = (
    <Modal
      open={releaseTarget !== null}
      title={V.releaseSlotConfirmTitle}
      onCancel={() => setReleaseTarget(null)}
      footer={null}
      destroyOnHidden
    >
      <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
        {V.releaseSlotConfirmBody.replace('{code}', releaseTarget?.parkingSlotCode ?? '')}
      </Typography.Text>
      <Flex gap={8}>
        <Button danger type="primary" loading={releaseBusy} disabled={releaseBusy} onClick={() => void confirmReleaseSlot()}>
          {V.releaseParkingSlot}
        </Button>
        <Button onClick={() => setReleaseTarget(null)} htmlType="button">{t.common.cancel}</Button>
      </Flex>
    </Modal>
  );

  // Chi tiết xe mở Drawer ngay tại chỗ bấm — Tổng quan · Chỗ đỗ xe · Ngừng gửi/Hủy đăng ký.
  function vehicleDetail() {
    if (!detailRow) return null;
    const row = detailRow;
    return (
      <Drawer
        title={V.vehicleTitle.replace('{plate}', row.licensePlate)}
        placement="right"
        size={720}
        open={detailVehicle !== null}
        onClose={() => setDetailVehicle(null)}
        destroyOnHidden
      >
        <Tabs
          items={[
            {
              key: 'overview', label: V.overviewTab,
              children: (
                <Descriptions
                  bordered
                  column={1}
                  size="small"
                  items={[
                    { key: 'plate', label: V.licensePlate, children: row.licensePlate },
                    { key: 'type', label: t.common.type, children: vehicleTypeLabel(row.type) },
                    {
                      key: 'household', label: V.householdIdField,
                      children: `${row.apartmentNumber ?? '—'} · ${row.householdHeadName ?? '—'}${row.householdEnded ? V.householdEndedMark : ''}`,
                    },
                    { key: 'registered', label: V.registered, children: row.registeredDate ?? '—' },
                    { key: 'status', label: t.common.status, children: vehicleStatusLabel(row.status) || '—' },
                    { key: 'statusChangedAt', label: statusChangedLabel(row.status), children: formatDateTime(row.statusChangedAt) },
                    { key: 'slot', label: V.parkingSlotTab, children: row.parkingSlotCode ?? V.noSlotAssigned },
                  ]}
                />
              ),
            },
            {
              key: 'parking', label: V.parkingSlotTab,
              children: (
                <>
                  <Typography.Text type='secondary'>
                    {row.parkingSlotCode ? V.currentSlot.replace('{code}', row.parkingSlotCode) : V.noSlotAssigned}
                  </Typography.Text>
                  <div style={{ marginTop: 12 }}>
                    {row.status !== 'SENDING' ? (
                      <Typography.Text type="secondary">
                        {row.status === 'PENDING_VERIFICATION' ? V.pendingVerifyHint : V.stoppedNoAssignHint}
                      </Typography.Text>
                    ) : row.parkingSlotId ? (
                      <Button onClick={() => setReleaseTarget(row)} htmlType='button' size='small'>
                        {V.releaseParkingSlot}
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
                        {V.assignParkingSlot}
                      </Button>
                    )}
                  </div>
                </>
              ),
            },
            {
              key: 'danger', label: V.dangerZone,
              children: residentMode ? (
                <>
                  {row.status === 'PENDING_VERIFICATION' && (
                    <div style={{ marginBottom: 16 }}>
                      <Typography.Paragraph>{V.cancelRegistrationHint}</Typography.Paragraph>
                      <Button onClick={() => setResidentAction({ mode: 'cancel', vehicle: row, reason: '' })} htmlType='button' danger>
                        {V.cancelMyRegistration}
                      </Button>
                    </div>
                  )}
                  {row.status === 'SENDING' && (
                    <div>
                      <Typography.Paragraph>{V.stopSendingHint}</Typography.Paragraph>
                      <Button onClick={() => setResidentAction({ mode: 'stop', vehicle: row, reason: '' })} htmlType='button' danger>
                        {V.stopSending}
                      </Button>
                    </div>
                  )}
                  {row.status !== 'PENDING_VERIFICATION' && row.status !== 'SENDING' && (
                    <Typography.Text type='secondary'>
                      {row.status === 'STOPPED' ? V.vehicleStoppedTerminal : V.vehicleCancelledTerminal}
                    </Typography.Text>
                  )}
                </>
              ) : (
                <>
                  {row.status === 'PENDING_VERIFICATION' && (
                    <div>
                      <Typography.Paragraph>{V.pendingVerifyHint}</Typography.Paragraph>
                      <Button onClick={() => setVehicleAction({ mode: 'verify', vehicle: row, decision: 'approved', reason: '' })} htmlType='button' type='primary'>
                        {V.verify}
                      </Button>
                    </div>
                  )}
                  {row.status === 'SENDING' && (
                    <>
                      <div style={{ marginBottom: 16 }}>
                        <Typography.Paragraph>{V.stopSendingHint}</Typography.Paragraph>
                        <Button onClick={() => setVehicleAction({ mode: 'stop', vehicle: row, decision: 'approved', reason: '' })} htmlType='button' danger>
                          {V.stopSending}
                        </Button>
                      </div>
                      <Divider />
                      <div>
                        <Typography.Paragraph>
                          {row.hasFeeItems ? V.cancelWithFeeHint : V.cancelRegistrationHint}
                        </Typography.Paragraph>
                        <Button
                          disabled={row.hasFeeItems === true}
                          onClick={() => setVehicleAction({ mode: 'cancel', vehicle: row, decision: 'approved', reason: '' })}
                          htmlType='button'
                          danger
                        >
                          {V.cancelRegistration}
                        </Button>
                      </div>
                    </>
                  )}
                  {(row.status === 'STOPPED' || row.status === 'CANCELLED') && (
                    <Typography.Text type='secondary'>
                      {row.status === 'STOPPED' ? V.vehicleStoppedTerminal : V.vehicleCancelledTerminal}
                    </Typography.Text>
                  )}
                </>
              ),
            },
          ]}
        />
      </Drawer>
    );
  }

  if (residentMode) {
    return (
      <div>
        <PageHeader
          title={V.titleResident}
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={openResidentCreate}>
              {V.newVehicle}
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
        <Drawer
          title={residentEditingId === null ? V.registerMyVehicle : V.editPendingVehicle}
          placement="right"
          open={formOpen}
          onClose={closeResidentForm}
          destroyOnHidden
          footer={
            <Flex justify="space-between">
              <Button onClick={closeResidentForm} htmlType='button'>{t.common.cancel}</Button>
              <Button type='primary' onClick={() => void saveResident()}>{residentEditingId === null ? V.registerMyVehicle : V.saveMyVehicle}</Button>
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
          {plateWarning && (
            <Alert
              role="alert"
              type="warning"
              showIcon
              style={{ marginBottom: 14 }}
              title={V.plateWarningText}
              action={(
                <Flex gap={8}>
                  <Button onClick={onConfirmPlateWarning} htmlType="button" type="primary">{V.continueWithPlate}</Button>
                  <Button onClick={() => { setPlateWarning(null); setResidentPending(null); }} htmlType="button">{t.common.cancel}</Button>
                </Flex>
              )}
            />
          )}
          <Form layout="vertical" onFinish={() => void saveResident()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={V.householdIdField}>
              <Input value={residentHouseholdLabel || (residentForm.householdId ? `#${residentForm.householdId}` : '—')} disabled />
            </Field>
            <Field label={V.licensePlate} error={residentPlateError ?? undefined}>
              <Input
                maxLength={20}
                value={residentForm.licensePlate}
                onChange={(e) => { setResidentForm({ ...residentForm, licensePlate: e.target.value }); setResidentPlateError(null); }}
                required
              />
            </Field>
            <Field label={t.common.type}>
              <AppSelect
                value={residentForm.type}
                onChange={(e) => setResidentForm({ ...residentForm, type: e.target.value as VehicleRequest['type'] })}
              >
                {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vehicleTypeLabel(vt)}</option>)}
              </AppSelect>
            </Field>
          </Form>
        </Drawer>

        {residentAction && (
          <Modal
            open
            title={<>{residentAction.mode === 'cancel' && `${V.cancelRegistration} — ${residentAction.vehicle.licensePlate}`}{residentAction.mode === 'stop' && `${V.stopSending} — ${residentAction.vehicle.licensePlate}`}</>}
            onCancel={() => setResidentAction(null)}
            footer={null}
            destroyOnHidden>

            <Typography.Text style={{ display: 'block', marginBottom: 12 }}>
              {residentAction.mode === 'cancel' ? V.cancelRegistrationHint : V.stopSendingHint}
            </Typography.Text>
            <Form name="submitResidentAction" layout="vertical" onFinish={() => void submitResidentAction()} style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}>
              {residentAction.mode === 'cancel' ? (
                <Field label={V.cancellationReason}>
                  <Input maxLength={500} value={residentAction.reason} onChange={(e) => setResidentAction({ ...residentAction, reason: e.target.value })} />
                </Field>
              ) : (
                <Field label={V.stopReason}>
                  <Input maxLength={500} value={residentAction.reason} onChange={(e) => setResidentAction({ ...residentAction, reason: e.target.value })} />
                </Field>
              )}
              <Button htmlType='submit' danger>
                {residentAction.mode === 'cancel' ? V.confirmCancellation : V.confirmStopSending}
              </Button>
              <Button onClick={() => setResidentAction(null)} htmlType='button'>{t.common.cancel}</Button>
            </Form>
          </Modal>
        )}

        {residentAssignTarget && (
          <Modal
            open
            title={V.assignSlotTitle.replace('{plate}', residentAssignTarget.vehicle.licensePlate)}
            onCancel={() => setResidentAssignTarget(null)}
            footer={null}
            destroyOnHidden>

            <Typography.Text type='secondary' style={{ display: 'block', marginBottom: 12 }}>
              {V.slotListHint}
            </Typography.Text>
            <Form name="onResidentAssignSlot" layout="vertical" onFinish={() => void onResidentAssignSlot()} style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: 12,
              alignItems: 'end'
            }}>
              <Field label={V.parkingSlotId}>
                <AppSelect
                  value={residentAssignTarget.slotId || undefined}
                  placeholder={V.selectFreeSlot}
                  onChange={(e) => setResidentAssignTarget({ ...residentAssignTarget, slotId: e.target.value })}
                  required
                >
                  {slots.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.code}{slot.area ? ` - ${slot.area}` : ''}{slot.description ? ` - ${slot.description}` : ''}
                    </option>
                  ))}
                </AppSelect>
              </Field>
              <Button htmlType='submit' type='primary' disabled={!residentAssignTarget.slotId}>{V.confirmAssignSlot}</Button>
              <Button onClick={() => setResidentAssignTarget(null)} htmlType='button'>{t.common.cancel}</Button>
            </Form>
          </Modal>
        )}

        <Card style={{
          marginBottom: 18
        }}>
          <Flex gap={12} align="flex-end" wrap="wrap">
            <div style={{ minWidth: 180 }}>
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{V.searchByPlate}</Typography.Text>
              <Input aria-label={V.searchByPlate} value={plateKeyword} onChange={(e) => setPlateKeyword(e.target.value)} placeholder={V.plateKeyword} status={filterPlateError ? 'error' : undefined} />
              {filterPlateError && <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>{filterPlateError}</Typography.Text>}
            </div>
            <div style={{ minWidth: 160 }}>
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{V.filterType}</Typography.Text>
              <AppSelect aria-label={V.filterType} value={residentTypeFilter} onChange={(e) => setResidentTypeFilter(e.target.value)}>
                <option value="">{V.allTypes}</option>
                {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vehicleTypeLabel(vt)}</option>)}
              </AppSelect>
            </div>
            <div style={{ minWidth: 180 }}>
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{V.filterStatus}</Typography.Text>
              <AppSelect aria-label={V.filterStatus} value={residentStatusFilter} onChange={(e) => setResidentStatusFilter(e.target.value)}>
                <option value="">{V.allStatuses}</option>
                <option value="PENDING_VERIFICATION">{V.pendingVerification}</option>
                <option value="SENDING">{V.sending}</option>
                <option value="STOPPED">{V.stopped}</option>
                <option value="CANCELLED">{V.cancelled}</option>
              </AppSelect>
            </div>
            <Button onClick={applyResidentFilters} htmlType='button' type='primary'>{t.common.search}</Button>
            <Button onClick={clearResidentFilters} htmlType='button'>{t.common.clear}</Button>
          </Flex>
        </Card>
        <Card style={{
          marginBottom: 18
        }}>
          <ResourceTable
            columns={[
              { key: 'licensePlate', label: V.plate },
              { key: 'type', label: t.common.type, render: (r) => vehicleTypeLabel(r.type) },
              { key: 'registeredDate', label: V.registered },
              { key: 'status', label: t.common.status, render: (r) => vehicleStatusLabel(r.status) },
              { key: 'parkingSlotCode', label: V.parkingSlotTab, render: (r) => r.parkingSlotCode ?? V.noSlotAssigned },
            ]}
            rows={items}
            extraActions={(row) => {
              const menuActions: { key: string; label: string; danger?: boolean }[] = [];
              if (row.status === 'PENDING_VERIFICATION') {
                menuActions.push({ key: 'cancel', label: V.cancelMyRegistration, danger: true });
              }
              if (row.status === 'SENDING') {
                menuActions.push({ key: 'stop', label: V.stopSending, danger: true });
                if (row.parkingSlotId) menuActions.push({ key: 'release-slot', label: V.releaseParkingSlot });
                else menuActions.push({ key: 'assign-slot', label: V.assignParkingSlot });
              }
              return (
                <>
                  {row.status === 'PENDING_VERIFICATION' && (
                    <Button onClick={() => startResidentEdit(row)} htmlType='button' size='small' type='primary'>
                      {V.editMyVehicle}
                    </Button>
                  )}
                  <Button onClick={() => viewVehicle(row)} htmlType='button' size='small'>{t.common.view}</Button>
                  {menuActions.length > 0 && (
                    <Dropdown
                      menu={{
                        items: moreMenuItems(menuActions),
                        onClick: ({ key }) => {
                          if (key === 'cancel') setResidentAction({ mode: 'cancel', vehicle: row, reason: '' });
                          else if (key === 'stop') setResidentAction({ mode: 'stop', vehicle: row, reason: '' });
                          else if (key === 'assign-slot') setResidentAssignTarget({ vehicle: row, slotId: '' });
                          else if (key === 'release-slot') setReleaseTarget(row);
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
        {releaseModal}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t.menu.vehicles}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {V.newVehicle}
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
      {/* Cảnh báo biển lịch sử nằm trong Drawer (PT-13) */}
      <Drawer
        title={editingId === null ? V.registerVehicleTitle : V.editVehicleTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void saveVehicle()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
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
        {plateWarning && (
          <Alert
            role="alert"
            type="warning"
            showIcon
            style={{ marginBottom: 14 }}
            title={V.plateWarningText}
            action={(
              <Flex gap={8}>
                <Button onClick={onConfirmPlateWarning} htmlType="button" type="primary">{V.continueWithPlate}</Button>
                <Button onClick={() => { setPlateWarning(null); setPendingPlateConfirm(null); }} htmlType="button">{t.common.cancel}</Button>
              </Flex>
            )}
          />
        )}
        <Form layout="vertical" onFinish={() => void saveVehicle()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>{V.vehicleDivider}</Divider>
          <Field label={t.common.household}>
            <AppSelect value={form.householdId || undefined} placeholder={V.selectHousehold} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {[h.householdCode, h.apartmentNumber ?? '', h.headName ?? h.ownerName ?? '', h.status === 'ENDED' ? V.householdEndedMark.trim() : '']
                    .filter(Boolean)
                    .join(' · ')}
                </option>
              ))}
            </AppSelect>
          </Field>
          <Field label={V.licensePlate} error={plateError ?? undefined}>
            <Input maxLength={20} value={form.licensePlate} onChange={(e) => { setForm({ ...form, licensePlate: e.target.value }); setPlateError(null); }} required />
          </Field>
          <Field label={t.common.type}>
            <AppSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as VehicleRequest['type'] })}>
              {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vehicleTypeLabel(vt)}</option>)}
            </AppSelect>
          </Field>
          <Field label={V.registeredDate}>
            <AppDatePicker value={form.registeredDate ?? ''} disabled={editingId !== null} onChange={(e) => setForm({ ...form, registeredDate: e.target.value })} />
          </Field>
          <Field label={V.parkingSlotOptional} help={editingStatus === 'PENDING_VERIFICATION' ? V.slotLockedPendingHint : undefined}>
            <AppSelect
              value={form.parkingSlotId ?? ''}
              disabled={editingStatus === 'PENDING_VERIFICATION'}
              onChange={(e) => setForm({ ...form, parkingSlotId: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">{V.noSlot}</option>
              {editingCurrentSlot && (
                <option value={editingCurrentSlot.id}>{editingCurrentSlot.code}{V.slotCurrentMark}</option>
              )}
              {slots.filter((slot) => slot.id !== editingCurrentSlot?.id).map((slot) => (
                <option key={slot.id} value={slot.id}>{slot.code}{slot.description ? ` - ${slot.description}` : ''}</option>
              ))}
            </AppSelect>
          </Field>
        </Form>
      </Drawer>

      {vehicleAction && (
        <Modal
          open
          title={<>{vehicleAction.mode === 'verify' && `${V.verify} — ${vehicleAction.vehicle.licensePlate}`}{vehicleAction.mode === 'stop' && `${V.stopSending} — ${vehicleAction.vehicle.licensePlate}`}{vehicleAction.mode === 'cancel' && `${V.cancelRegistration} — ${vehicleAction.vehicle.licensePlate}`}</>}
          onCancel={() => setVehicleAction(null)}
          footer={null}
          destroyOnHidden>

          {vehicleAction.mode === 'verify' && (
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 12 }}>
              <Descriptions.Item label={V.licensePlate}>{vehicleAction.vehicle.licensePlate}</Descriptions.Item>
              <Descriptions.Item label={t.common.type}>{vehicleTypeLabel(vehicleAction.vehicle.type)}</Descriptions.Item>
              <Descriptions.Item label={t.common.household}>
                {vehicleAction.vehicle.apartmentNumber ?? '—'} · {vehicleAction.vehicle.householdHeadName ?? '—'}
                {vehicleAction.vehicle.householdEnded ? V.householdEndedMark : ''}
              </Descriptions.Item>
              <Descriptions.Item label={V.registered}>{formatDateDmy(vehicleAction.vehicle.registeredDate, locale) || '—'}</Descriptions.Item>
            </Descriptions>
          )}
          {vehicleAction.mode === 'stop' && (
            <Typography.Text style={{ display: 'block', marginBottom: 12 }}>{V.stopSendingHint}</Typography.Text>
          )}
          {vehicleAction.mode === 'cancel' && (
            <Typography.Text style={{ display: 'block', marginBottom: 12 }}>
              {vehicleAction.vehicle.hasFeeItems ? V.cancelWithFeeHint : V.cancelRegistrationHint}
            </Typography.Text>
          )}
          <Form name="submitVehicleAction" layout="vertical" onFinish={() => void submitVehicleAction()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            {vehicleAction.mode === 'verify' && (
              <Field label={V.verificationDecision}>
                <AppSelect
                  value={vehicleAction.decision}
                  onChange={(e) => setVehicleAction({ ...vehicleAction, decision: e.target.value as 'approved' | 'rejected' })}
                >
                  <option value="approved">{V.approved}</option>
                  <option value="rejected">{V.rejected}</option>
                </AppSelect>
              </Field>
            )}
            {vehicleAction.mode === 'verify' && (
              <Field label={V.verificationReason}>
                <Input maxLength={500} value={vehicleAction.reason} onChange={(e) => setVehicleAction({ ...vehicleAction, reason: e.target.value })} />
              </Field>
            )}
            {vehicleAction.mode === 'stop' && (
              <Field label={V.stopReason}>
                <Input maxLength={500} value={vehicleAction.reason} onChange={(e) => setVehicleAction({ ...vehicleAction, reason: e.target.value })} />
              </Field>
            )}
            {vehicleAction.mode === 'cancel' && (
              <Field label={V.cancellationReason}>
                <Input maxLength={500} value={vehicleAction.reason} onChange={(e) => setVehicleAction({ ...vehicleAction, reason: e.target.value })} required />
              </Field>
            )}
            <Button htmlType='submit' danger={vehicleAction.mode !== 'verify'} type={vehicleAction.mode === 'verify' ? 'primary' : undefined}>
              {vehicleAction.mode === 'verify' && V.confirmVerification}
              {vehicleAction.mode === 'stop' && V.confirmStopSending}
              {vehicleAction.mode === 'cancel' && V.confirmCancellation}
            </Button>
            <Button onClick={() => setVehicleAction(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      {assignTarget && (
        <Modal
          open
          title={V.assignSlotTitle.replace('{plate}', assignTarget.vehicle.licensePlate)}
          onCancel={() => setAssignTarget(null)}
          footer={null}
          destroyOnHidden>

          <Form name="onAssignSlot" layout="vertical" onFinish={() => void onAssignSlot()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={V.parkingSlotTab}>
              <AppSelect value={assignTarget.slotId} onChange={(e) => setAssignTarget({ ...assignTarget, slotId: Number(e.target.value) })} required>
                <option value={0}>{V.selectFreeSlot}</option>
                {slots.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
              </AppSelect>
            </Field>
            <Button htmlType='submit' type='primary'>{V.confirmAssignSlot}</Button>
            <Button onClick={() => setAssignTarget(null)} htmlType='button'>{t.common.cancel}</Button>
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
          <Field label={V.filterStatus}>
            <AppSelect value={filterForm.status} onChange={(e) => setFilterForm({ ...filterForm, status: e.target.value })}>
              <option value="">{V.allStatuses}</option>
              <option value="PENDING_VERIFICATION">{V.pendingVerification}</option>
              <option value="SENDING">{V.sending}</option>
              <option value="STOPPED">{V.stopped}</option>
              <option value="CANCELLED">{V.cancelled}</option>
            </AppSelect>
          </Field>
          <Field label={V.filterType}>
            <AppSelect value={filterForm.type} onChange={(e) => setFilterForm({ ...filterForm, type: e.target.value })}>
              <option value="">{V.allTypes}</option>
              {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vehicleTypeLabel(vt)}</option>)}
            </AppSelect>
          </Field>
          <Field label={V.filterByPlate} error={filterPlateError ?? undefined}>
            <Input value={filterForm.plate} onChange={(e) => { setFilterForm({ ...filterForm, plate: e.target.value }); setFilterPlateError(null); }} />
          </Field>
          <Field label={V.apartmentNumber}>
            <Input value={filterForm.apartmentNumber} onChange={(e) => setFilterForm({ ...filterForm, apartmentNumber: e.target.value })} />
          </Field>
          <Field label={V.headName}>
            <Input value={filterForm.headName} onChange={(e) => setFilterForm({ ...filterForm, headName: e.target.value })} />
          </Field>
          <Button onClick={() => {
            if (filterForm.plate.trim() && !validatePlate(filterForm.plate)) {
              setFilterPlateError(V.plateInvalid);
              return;
            }
            setFilterPlateError(null);
            applyFilters();
          }} htmlType='button' type='primary'>{V.searchVehicles}</Button>
          <Button onClick={() => {
            setFilterForm({ status: '', type: '', plate: '', apartmentNumber: '', headName: '' });
            setAppliedFilters({});
            setFilterPlateError(null);
          }} htmlType='button'>{t.common.clear}</Button>
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'licensePlate', label: V.plate },
            { key: 'type', label: t.common.type, render: (r) => vehicleTypeLabel(r.type) },
            {
              key: 'apartmentNumber', label: t.common.apartment,
              render: (r) => `${r.apartmentNumber ?? '—'}${r.householdEnded ? V.householdEndedMark : ''}`,
            },
            { key: 'householdHeadName', label: V.headOfHousehold, render: (r) => r.householdHeadName ?? '' },
            { key: 'registeredDate', label: V.registered, render: (r) => formatDateDmy(r.registeredDate, locale) },
            {
              key: 'status', label: t.common.status,
              render: (r) => (
                <>
                  {vehicleStatusLabel(r.status)}
                  {r.status === 'SENDING' && r.hasFeeItems ? <Typography.Text type="secondary"> · {V.hasFeeItemsMark}</Typography.Text> : null}
                </>
              ),
            },
            { key: 'parkingSlotCode', label: V.parkingSlotTab, render: (r) => r.parkingSlotCode ?? V.noSlotAssigned },
          ]}
          rows={items}
          extraActions={(row) => {
            const menuActions: { key: string; label: string; danger?: boolean; disabled?: boolean }[] = [];
            if (row.status === 'SENDING') {
              menuActions.push(
                { key: 'stop', label: V.stopSending, danger: true },
                { key: 'cancel', label: V.cancelRegistration, danger: true, disabled: row.hasFeeItems === true },
              );
              if (row.parkingSlotId) menuActions.push({ key: 'release-slot', label: V.releaseParkingSlot });
              else menuActions.push({ key: 'assign-slot', label: V.assignParkingSlot });
            }
            return (
              <>
                {(!row.status || row.status === 'PENDING_VERIFICATION' || row.status === 'SENDING') && (
                  <Button onClick={() => startEdit(row)} htmlType='button' size='small' type='primary'>{t.common.edit}</Button>
                )}
                <Button onClick={() => viewVehicle(row)} htmlType='button' size='small'>{t.common.view}</Button>
                {row.status === 'PENDING_VERIFICATION' && (
                  <Button
                    onClick={() => setVehicleAction({ mode: 'verify', vehicle: row, decision: 'approved', reason: '' })}
                    htmlType='button'
                    size='small'
                    type='primary'>
                    {V.verify}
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
                        else if (key === 'release-slot') setReleaseTarget(row);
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
        {releaseModal}
    </div>
  );
}
