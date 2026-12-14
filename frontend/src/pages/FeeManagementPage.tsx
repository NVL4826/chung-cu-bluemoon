import { useCallback, useEffect, useState } from 'react';
import { feeCollectionService, feeTypeService, type FeeTypeRequest } from '../services/fee.service';
import { errorMessage } from '../services/api';
import type { FeeCalculationType, FeeCollection, FeeType } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

export default function FeeManagementPage() {
  const { t } = useLocale();
  const calcTypeLabel = (v: string): string => {
    const map: Record<string, string> = {
      PER_AREA: t.pages.fees.calcAreaCode, PER_VEHICLE: t.pages.fees.calcVehicleCode,
      COLLECTION_ON_BEHALF: t.pages.fees.calcOnBehalfCode,
    };
    return map[v] ?? v;
  };
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [collections, setCollections] = useState<FeeCollection[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | undefined>(undefined);
  const emptyTypeForm: FeeTypeRequest = { name: '', description: '', calculationType: 'PER_AREA' };
  const [typeForm, setTypeForm] = useState<FeeTypeRequest>(emptyTypeForm);
  const [formOpen, setFormOpen] = useState(false);
  const [stopTarget, setStopTarget] = useState<FeeType | null>(null);
  const [statsMonth, setStatsMonth] = useState('');
  const [stats, setStats] = useState<Record<string, number> | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [feeTypes, page] = await Promise.all([
        feeTypeService.listAll(),
        feeCollectionService.list(0, 50),
      ]);
      setFeeTypes(feeTypes);
      setCollections(page.content);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function saveType() {
    setError(null);
    try {
      if (editingTypeId === null) {
        await feeTypeService.create(typeForm);
      } else {
        await feeTypeService.update(editingTypeId, { ...typeForm, version: editingVersion });
      }
      setEditingTypeId(null);
      setEditingVersion(undefined);
      setTypeForm(emptyTypeForm);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.fees}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(true); }}>
            {t.pages.fees.newFeeType}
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

      <Drawer
        title={editingTypeId === null ? t.pages.fees.newFeeType : t.pages.fees.editFeeType}
        placement="right"
        open={formOpen}
        onClose={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(false); }}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={() => { setEditingTypeId(null); setEditingVersion(undefined); setTypeForm(emptyTypeForm); setFormOpen(false); }} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void saveType()}>{editingTypeId === null ? t.pages.fees.createFeeType : t.common.saveChanges}</Button>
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
        <Form layout="vertical" onFinish={() => void saveType()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>{t.pages.fees.feeTypeDivider}</Divider>
          <Field label={t.common.name}>
            <Input value={typeForm.name} maxLength={100} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} required />
          </Field>
          <Field label={t.pages.fees.descriptionOptional}>
            <Input value={typeForm.description ?? ''} maxLength={500} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} />
          </Field>
          <Field label={t.pages.fees.expectedCalculation}>
            <AppSelect
              value={typeForm.calculationType}
              onChange={(e) => setTypeForm({ ...typeForm, calculationType: e.target.value as FeeCalculationType })}
              required
            >
              <option value="PER_AREA">{t.pages.fees.calcPerArea}</option>
              <option value="PER_VEHICLE">{t.pages.fees.calcPerVehicle}</option>
              <option value="COLLECTION_ON_BEHALF">{t.pages.fees.calcOnBehalf}</option>
            </AppSelect>
          </Field>
        </Form>
      </Drawer>
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{t.pages.fees.feeTypes}</Typography.Title>
        <ResourceTable
          columns={[
            { key: 'name', label: t.common.name },
            { key: 'description', label: t.common.description, render: (r) => r.description ?? '' },
            { key: 'calculationType', label: t.pages.fees.expectedCalculation, render: (r) => calcTypeLabel(r.calculationType) },
            { key: 'active', label: t.pages.fees.applying, render: (r) => (r.active ? t.common.yes : t.common.no) },
          ]}
          rows={feeTypes}
          onEdit={(row) => {
            setEditingTypeId(row.id);
            setEditingVersion(row.version);
            setTypeForm({ name: row.name, description: row.description ?? '', calculationType: row.calculationType });
            setFormOpen(true);
          }}
          extraActions={(row) => row.active ? (
            <Button
              onClick={() => setStopTarget(row)}
              htmlType='button'
              size='small'
              danger>
              {t.pages.fees.stopApplying}
            </Button>
          ) : null}
        />
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{t.pages.fees.feeCollections}</Typography.Title>
        <Typography.Text type='secondary'>
          {t.pages.fees.collectionsHint}
        </Typography.Text>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', marginTop: 16 }}>
          <Field label={t.pages.fees.statisticsMonth}>
            <AppDatePicker picker="month" value={statsMonth} onChange={(e) => setStatsMonth(e.target.value)} />
          </Field>
          <Button
            onClick={() => {
              if (!statsMonth) return;
              feeCollectionService.statistics(statsMonth).then(setStats).catch((err) => setError(errorMessage(err)));
            }}
            htmlType='button'>
            {t.pages.fees.showStatistics}
          </Button>
        </div>
        {stats && (
          <p>
            {t.pages.fees.expected}: {stats.expectedAmount} · {t.pages.fees.collected}: {stats.collectedAmount} · {t.pages.fees.remaining}:{' '}
            {stats.remainingAmount} · {t.pages.fees.rate}: {Number((stats.collectionRate ?? 0).toFixed(1))}%
          </p>
        )}
        <ResourceTable
          columns={[
            { key: 'householdCode', label: t.common.household },
            { key: 'feeTypeName', label: t.pages.fees.feeType },
            { key: 'yearMonth', label: t.common.month },
            { key: 'amount', label: t.common.amount },
            { key: 'isPaid', label: t.pages.fees.paid, render: (r) => (r.isPaid ? t.common.yes : t.common.no) },
          ]}
          rows={collections}
        />
      </Card>

      <Modal
        open={stopTarget !== null}
        title={t.pages.fees.stopTitle}
        onOk={() => {
          const row = stopTarget;
          setStopTarget(null);
          if (row) feeTypeService.stopApplying(row.id).then(reload).catch((err) => setError(errorMessage(err)));
        }}
        onCancel={() => setStopTarget(null)}
        okText={t.pages.fees.confirmStop}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>{stopTarget ? t.pages.fees.stopBody.replace('{name}', stopTarget.name) : t.pages.fees.stopTitle}</Typography.Text>
      </Modal>
    </div>
  );
}
