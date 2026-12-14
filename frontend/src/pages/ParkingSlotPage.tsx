import { useCallback, useEffect, useState } from 'react';
import { parkingSlotService, type VehicleBySlotView } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { ParkingSlot } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Drawer, Flex, Form, Input, Typography, Checkbox } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

function slotStatus(slot: ParkingSlot): string {
  if (slot.occupancyStatus) return slot.occupancyStatus;
  if (slot.stopped) return 'STOPPED';
  if (slot.occupied) return 'OCCUPIED';
  return 'EMPTY';
}

export default function ParkingSlotPage() {
  const { t } = useLocale();
  const slotStatusLabel = (slot: ParkingSlot): string => {
    const s = slotStatus(slot);
    return s === 'STOPPED' ? t.pages.parkingSlots.statusStopped
      : s === 'OCCUPIED' ? t.pages.parkingSlots.statusOccupied
        : s === 'EMPTY' ? t.pages.parkingSlots.statusEmpty : s;
  };
  const [items, setItems] = useState<ParkingSlot[]>([]);
  const [codeFilter, setCodeFilter] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [slotVehicle, setSlotVehicle] = useState<VehicleBySlotView | null>(null);
  const [, setForm] = useState({ code: '', area: '', description: '' });
  const [antdForm] = Form.useForm();
  const [formOpen, setFormOpen] = useState(false);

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
        setSuccess(t.pages.parkingSlots.created);
      } else {
        await parkingSlotService.update(editingId, payload);
        setSuccess(t.pages.parkingSlots.updatedMsg);
      }
      setEditingId(null);
      setForm({ code: '', area: '', description: '' });
      antdForm.resetFields();
      setFormOpen(false);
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
      setSuccess(t.pages.parkingSlots.stopped);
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

  function openCreate() {
    setEditingId(null);
    setForm({ code: '', area: '', description: '' });
    antdForm.resetFields();
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setForm({ code: '', area: '', description: '' });
    antdForm.resetFields();
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title={t.menu.parkingSlots}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.parkingSlots.newSlot}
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

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          <Input aria-label={t.pages.parkingSlots.slotCodeContains} placeholder={t.pages.parkingSlots.slotCodeContains} value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)} />
          <Checkbox checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)}>{t.pages.parkingSlots.freeSlotsOnly}
                      </Checkbox>
          <Button onClick={() => void reload()} htmlType='button' type='primary'>{t.common.search}</Button>
        </div>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'code', label: t.common.code },
            { key: 'area', label: t.pages.parkingSlots.area, render: (r) => r.area ?? '' },
            { key: 'description', label: t.common.description, render: (r) => r.description ?? '' },
            { key: 'occupancyStatus', label: t.common.status, render: (r) => slotStatusLabel(r) },
            { key: 'currentVehiclePlate', label: t.pages.parkingSlots.currentVehicle, render: (r) => r.currentVehiclePlate ?? '' },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setForm({ code: row.code, area: row.area ?? '', description: row.description ?? '' });
            antdForm.setFieldsValue({ code: row.code, area: row.area ?? '', description: row.description ?? '' });
            setFormOpen(true);
          }}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onViewVehicle(row.id)} htmlType='button' size='small'>{t.pages.parkingSlots.viewVehicle}</Button>
              {!row.stopped && (
                <Button
                  onClick={() => void onStopUsing(row.id)}
                  htmlType='button'
                  size='small'
                  danger>{t.pages.parkingSlots.stopUsing}</Button>
              )}
            </>
          )}
        />
      </Card>

      <Drawer
        title={editingId === null ? t.pages.parkingSlots.createTitle : t.pages.parkingSlots.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => antdForm.submit()}>{editingId === null ? t.pages.parkingSlots.createSlot : t.common.saveChanges}</Button>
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
        <Form form={antdForm} layout="vertical" onFinish={(v) => void onFinish(v)}>
          <Form.Item label={t.common.code} name="code" rules={[{ required: true, message: t.common.code }]}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item label={t.pages.parkingSlots.area} name="area">
            <Input maxLength={200} />
          </Form.Item>
          <Form.Item label={t.common.description} name="description">
            <Input maxLength={200} />
          </Form.Item>
        </Form>
      </Drawer>

      {slotVehicle && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.parkingSlots.vehicleAtSlot.replace('{code}', slotVehicle.slot.code)}</Typography.Title>
          {slotVehicle.vehicle ? (
            <p>
              {t.pages.parkingSlots.plate}: {slotVehicle.vehicle.licensePlate} · {t.common.type}: {slotVehicle.vehicle.type} · {t.common.status}:{' '}
              {slotVehicle.vehicle.status ?? '—'} · {t.pages.parkingSlots.apartment}: {slotVehicle.vehicle.apartmentNumber ?? '—'} ·
              {t.pages.parkingSlots.headOfHousehold}: {slotVehicle.vehicle.householdHeadName ?? '—'}
            </p>
          ) : (
            <Typography.Text type='secondary'>{t.pages.parkingSlots.noVehicle}</Typography.Text>
          )}
        </Card>
      )}
    </div>
  );
}
