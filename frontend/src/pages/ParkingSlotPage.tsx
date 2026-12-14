import { useCallback, useEffect, useMemo, useState } from 'react';
import { parkingSlotService, type VehicleBySlotView } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { ParkingSlot } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { formatDateDmy } from '../i18n/labels';
import { Alert, Button, Card, Checkbox, Descriptions, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

function slotStatus(slot: ParkingSlot): string {
  if (slot.occupancyStatus) return slot.occupancyStatus;
  if (slot.stopped) return 'STOPPED';
  if (slot.occupied) return 'OCCUPIED';
  return 'EMPTY';
}

export default function ParkingSlotPage() {
  const { t, locale } = useLocale();
  const PS = t.pages.parkingSlots;
  const slotStatusLabel = (slot: ParkingSlot): string => {
    const s = slotStatus(slot);
    return s === 'STOPPED' ? PS.statusStopped
      : s === 'OCCUPIED' ? PS.statusOccupied
        : s === 'EMPTY' ? PS.statusEmpty : s;
  };
  const vehicleTypeLabel = (v: string | null | undefined): string =>
    v === 'MOTORBIKE' ? t.pages.vehicles.typeMotorbike : v === 'CAR' ? t.pages.vehicles.typeCar : (v ?? '—');
  const vehicleStatusLabel = (v: string | null | undefined): string => {
    const map: Record<string, string> = {
      PENDING_VERIFICATION: t.pages.vehicles.statusPendingCode, SENDING: t.pages.vehicles.statusSendingCode,
      STOPPED: t.pages.vehicles.statusStoppedCode, CANCELLED: t.pages.vehicles.statusCancelledCode,
    };
    return v ? (map[v] ?? `${t.common.unknown} (${v})`) : '—';
  };

  const [items, setItems] = useState<ParkingSlot[]>([]);
  const [filters, setFilters] = useState({ code: '', area: '', usage: '', freeOnly: false });
  const [appliedFilters, setAppliedFilters] = useState({ code: '', area: '', usage: '', freeOnly: false });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingEverAssigned, setEditingEverAssigned] = useState(false);
  const [slotVehicle, setSlotVehicle] = useState<VehicleBySlotView | null>(null);
  const [stopTarget, setStopTarget] = useState<ParkingSlot | null>(null);
  const [stopBusy, setStopBusy] = useState(false);
  const [, setForm] = useState({ code: '', area: '', description: '' });
  const [antdForm] = Form.useForm();
  const [formOpen, setFormOpen] = useState(false);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const all = await parkingSlotService.list({
        ...(appliedFilters.code.trim() ? { code: appliedFilters.code.trim() } : {}),
        ...(appliedFilters.freeOnly ? { free: true } : {}),
      });
      let rows = Array.isArray(all) ? all : [];
      const areaKw = appliedFilters.area.trim().toLowerCase();
      if (areaKw) {
        rows = rows.filter((r) => `${r.area ?? ''} ${r.description ?? ''}`.toLowerCase().includes(areaKw));
      }
      if (appliedFilters.usage === 'active') rows = rows.filter((r) => !r.stopped);
      if (appliedFilters.usage === 'stopped') rows = rows.filter((r) => r.stopped);
      rows.sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
      setItems(rows);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [appliedFilters]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filtersDirty = useMemo(
    () => filters.code !== '' || filters.area !== '' || filters.usage !== '' || filters.freeOnly,
    [filters],
  );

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
        setSuccess(PS.created);
      } else {
        await parkingSlotService.update(editingId, payload);
        setSuccess(PS.updatedMsg);
      }
      setEditingId(null);
      setEditingEverAssigned(false);
      setForm({ code: '', area: '', description: '' });
      antdForm.resetFields();
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmStopUsing() {
    if (!stopTarget) return;
    setStopBusy(true);
    setError(null);
    try {
      await parkingSlotService.stopUsing(stopTarget.id);
      setSuccess(PS.stopped);
      setStopTarget(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStopBusy(false);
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

  function openCreate() {
    setEditingId(null);
    setEditingEverAssigned(false);
    setForm({ code: '', area: '', description: '' });
    antdForm.resetFields();
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setEditingEverAssigned(false);
    setForm({ code: '', area: '', description: '' });
    antdForm.resetFields();
    setFormOpen(false);
  }

  const occupied = (row: ParkingSlot) => Boolean(row.currentVehicleId || row.currentVehiclePlate);

  return (
    <div>
      <PageHeader
        title={t.menu.parkingSlots}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {PS.newSlot}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{PS.slotCodeContains}</Typography.Text>
            <Input aria-label={PS.slotCodeContains} placeholder={PS.slotCodeContains} value={filters.code} onChange={(e) => setFilters({ ...filters, code: e.target.value })} />
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{PS.filterArea}</Typography.Text>
            <Input aria-label={PS.filterArea} placeholder={PS.filterArea} value={filters.area} onChange={(e) => setFilters({ ...filters, area: e.target.value })} />
          </div>
          <div style={{ minWidth: 170 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{PS.usageStatus}</Typography.Text>
            <select
              aria-label={PS.usageStatus}
              value={filters.usage}
              onChange={(e) => setFilters({ ...filters, usage: e.target.value })}
              style={{ width: '100%', height: 32 }}
            >
              <option value="">{PS.usageAll}</option>
              <option value="active">{PS.usageActive}</option>
              <option value="stopped">{PS.usageStopped}</option>
            </select>
          </div>
          <Checkbox checked={filters.freeOnly} onChange={(e) => setFilters({ ...filters, freeOnly: e.target.checked })}>{PS.freeSlotsOnly}</Checkbox>
          <Button onClick={() => setAppliedFilters(filters)} htmlType="button" type="primary">{t.common.search}</Button>
          <Button
            disabled={!filtersDirty}
            onClick={() => {
              const cleared = { code: '', area: '', usage: '', freeOnly: false };
              setFilters(cleared);
              setAppliedFilters(cleared);
            }}
            htmlType="button"
          >
            {t.common.clear}
          </Button>
        </Flex>
      </Card>

      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          columns={[
            { key: 'code', label: t.common.code },
            { key: 'area', label: PS.area, render: (r) => r.area ?? '' },
            { key: 'description', label: t.common.description, render: (r) => r.description ?? '' },
            { key: 'occupancyStatus', label: t.common.status, render: (r) => slotStatusLabel(r) },
            { key: 'currentVehiclePlate', label: PS.currentVehicle, render: (r) => r.currentVehiclePlate ?? '—' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setEditingEverAssigned(Boolean(row.everAssigned));
            setForm({ code: row.code, area: row.area ?? '', description: row.description ?? '' });
            antdForm.setFieldsValue({ code: row.code, area: row.area ?? '', description: row.description ?? '' });
            setFormOpen(true);
          }}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onViewVehicle(row.id)} htmlType="button" size="small">{PS.viewVehicle}</Button>
              {!row.stopped && (
                occupied(row) ? (
                  <Typography.Text type="secondary">
                    {PS.stopBlockedOccupied.replace('{plate}', row.currentVehiclePlate ?? '')}
                  </Typography.Text>
                ) : (
                  <Button onClick={() => setStopTarget(row)} htmlType="button" size="small" danger type="text">
                    {PS.stopUsing}
                  </Button>
                )
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={editingId === null ? PS.createTitle : PS.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" onClick={() => antdForm.submit()}>{editingId === null ? PS.createSlot : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form form={antdForm} layout="vertical" onFinish={(v) => void onFinish(v)}>
          <Form.Item
            label={t.common.code}
            name="code"
            rules={[{ required: true, message: PS.codeRequired }]}
            extra={editingEverAssigned ? PS.everAssignedLocked : undefined}
          >
            <Input maxLength={20} disabled={editingEverAssigned} />
          </Form.Item>
          <Form.Item label={PS.area} name="area">
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label={t.common.description} name="description">
            <Input maxLength={200} />
          </Form.Item>
        </Form>
      </Drawer>

      {slotVehicle && (
        <Card style={{ marginBottom: 18 }}>
          <Flex justify="space-between" align="center">
            <Typography.Title level={2} style={{ marginTop: 0, marginBottom: 0 }}>
              {PS.vehicleAtSlot.replace('{code}', slotVehicle.slot.code)}
            </Typography.Title>
            <Button onClick={() => setSlotVehicle(null)} htmlType="button" size="small">{PS.closeResult}</Button>
          </Flex>
          {slotVehicle.vehicle ? (
            <Descriptions bordered column={1} size="small" style={{ marginTop: 16 }}>
              <Descriptions.Item label={PS.plate}>{slotVehicle.vehicle.licensePlate}</Descriptions.Item>
              <Descriptions.Item label={PS.vehicleType}>{vehicleTypeLabel(slotVehicle.vehicle.type)}</Descriptions.Item>
              <Descriptions.Item label={t.common.status}>{vehicleStatusLabel(slotVehicle.vehicle.status)}</Descriptions.Item>
              <Descriptions.Item label={PS.apartment}>
                {slotVehicle.vehicle.apartmentNumber ?? '—'}
                {slotVehicle.vehicle.householdEnded ? t.pages.vehicles.householdEndedMark : ''}
              </Descriptions.Item>
              <Descriptions.Item label={PS.headOfHousehold}>{slotVehicle.vehicle.householdHeadName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={t.pages.vehicles.registered}>{formatDateDmy(slotVehicle.vehicle.registeredDate, locale) || '—'}</Descriptions.Item>
            </Descriptions>
          ) : (
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12 }}>
              {slotVehicle.slot.stopped ? PS.stoppedNoVehicle : PS.noVehicle}
            </Typography.Text>
          )}
        </Card>
      )}

      <Modal
        open={stopTarget !== null}
        title={PS.stopConfirmTitle}
        onCancel={() => setStopTarget(null)}
        footer={null}
        destroyOnHidden
      >
        <Typography.Text style={{ display: 'block', marginBottom: 16 }}>
          {stopTarget ? PS.stopConfirmBody.replace('{code}', stopTarget.code) : PS.stopConfirmTitle}
        </Typography.Text>
        <Flex gap={8}>
          <Button danger type="primary" loading={stopBusy} disabled={stopBusy} onClick={() => void confirmStopUsing()}>{PS.stopUsing}</Button>
          <Button onClick={() => setStopTarget(null)} htmlType="button">{t.common.cancel}</Button>
        </Flex>
      </Modal>
    </div>
  );
}
