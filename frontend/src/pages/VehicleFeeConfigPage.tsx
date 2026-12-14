import { useCallback, useEffect, useState } from 'react';
import { vehicleFeeConfigService, type VehicleFeeConfigRequest } from '../services/vehicle.service';
import { errorMessage } from '../services/api';
import type { VehicleFeeConfig } from '../types/domain';
import { VEHICLE_TYPES } from '../types/domain';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Drawer, Flex, Form, InputNumber, Select, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

const money = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;

export default function VehicleFeeConfigPage() {
  const { t } = useLocale();
  const CFG = t.pages.vehicleFeeConfigs;
  const ticketTypeLabel = (v: string): string =>
    (v === 'MONTHLY' ? CFG.monthly : v === 'DAILY' ? CFG.daily : `${t.common.unknown} (${v})`);
  const vehicleTypeLabel = (v: string): string =>
    (v === 'MOTORBIKE' ? t.pages.vehicles.typeMotorbike : v === 'CAR' ? t.pages.vehicles.typeCar : `${t.common.unknown} (${v})`);
  const [items, setItems] = useState<VehicleFeeConfig[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  const [antdForm] = Form.useForm();
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);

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

  async function onFinish(values: VehicleFeeConfigRequest) {
    setDuplicateError(null);
    const duplicate = items.some(
      (c) => c.id !== editingId && c.vehicleType === values.vehicleType && c.ticketType === values.ticketType,
    );
    if (duplicate) {
      setDuplicateError(CFG.duplicatePair);
      return;
    }
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const payload = { ...values, price: Number(values.price) };
      if (editingId === null) {
        await vehicleFeeConfigService.create(payload);
        setSuccess(CFG.createdSuccess);
      } else {
        await vehicleFeeConfigService.update(editingId, payload);
        setSuccess(CFG.updatedSuccess);
      }
      setEditingId(null);
      antdForm.resetFields();
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setDuplicateError(null);
    antdForm.resetFields();
    antdForm.setFieldsValue({ vehicleType: 'MOTORBIKE', ticketType: 'MONTHLY', price: undefined });
    setFormOpen(true);
  }

  function closeForm() {
    setEditingId(null);
    setDuplicateError(null);
    antdForm.resetFields();
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title={t.menu.vehicleFeeConfigs}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {CFG.newConfig}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          columns={[
            { key: 'vehicleType', label: CFG.vehicleType, render: (r) => vehicleTypeLabel(r.vehicleType) },
            { key: 'ticketType', label: CFG.ticketType, render: (r) => ticketTypeLabel(r.ticketType) },
            { key: 'price', label: CFG.priceUnit, render: (r) => money(r.price) },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setDuplicateError(null);
            antdForm.setFieldsValue({ vehicleType: row.vehicleType, ticketType: row.ticketType, price: row.price });
            setFormOpen(true);
          }}
        />
      </Card>

      <Drawer
        title={editingId === null ? CFG.createTitle : CFG.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" loading={busy} disabled={busy} onClick={() => antdForm.submit()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        {duplicateError && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={duplicateError} />}
        <Form
          form={antdForm}
          layout="vertical"
          onFinish={(v) => void onFinish(v)}
        >
          <Form.Item label={CFG.vehicleType} name="vehicleType" rules={[{ required: true, message: t.common.type }]}>
            <Select options={VEHICLE_TYPES.map((vt) => ({ value: vt, label: vehicleTypeLabel(vt) }))} />
          </Form.Item>
          <Form.Item label={CFG.ticketType} name="ticketType" rules={[{ required: true, message: t.common.type }]}>
            <Select options={[{ value: 'MONTHLY', label: CFG.monthly }, { value: 'DAILY', label: CFG.daily }]} />
          </Form.Item>
          <Form.Item
            label={CFG.priceUnit}
            name="price"
            rules={[
              { required: true, message: CFG.priceInvalid },
              {
                validator: async (_rule, value: number | null) => {
                  if (value == null || !Number.isInteger(value) || value <= 0) {
                    throw new Error(CFG.priceInvalid);
                  }
                },
              },
            ]}
          >
            <InputNumber min={1} step={1} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Typography.Text type="secondary">{CFG.priceInvalid}</Typography.Text>
        </Form>
      </Drawer>
    </div>
  );
}
