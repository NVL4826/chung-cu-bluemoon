import { useCallback, useEffect, useState } from 'react';
import { donationCampaignService, donationService, type DonationRequest } from '../services/donation.service';
import { householdService } from '../services/household.service';
import { errorMessage } from '../services/api';
import type { Donation, DonationCampaign, Household } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Dropdown, Flex, Form, Input, Modal, Tabs, Typography, Checkbox } from 'antd';
import type { MenuProps } from 'antd';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';

export default function DonationPage() {
  const { t } = useLocale();
  const [items, setItems] = useState<Donation[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [campaigns, setCampaigns] = useState<DonationCampaign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  // UC043 bước 5: hộ phải xác nhận lại số tiền trước khi lưu; chưa xác nhận thì chưa lưu.
  const [amountConfirmed, setAmountConfirmed] = useState(false);
  const [form, setForm] = useState<DonationRequest>({
    householdId: 0, donationCampaignId: 0, amount: 0, donationDate: '',
  });
  const [success, setSuccess] = useState<string | null>(null);
  const [registerForm, setRegisterForm] = useState({ campaignId: 0, householdId: 0, amountVnd: '' });
  const [unpaidCampaignId, setUnpaidCampaignId] = useState(0);
  const [unpaidFilters, setUnpaidFilters] = useState({ apartmentNumber: '', headName: '' });
  const [unpaidItems, setUnpaidItems] = useState<Donation[]>([]);
  const [registerAmountConfirmed, setRegisterAmountConfirmed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [pendingCancel, setPendingCancel] = useState<{ id: number; householdCode: string } | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [allDonations, households, campaignList] = await Promise.all([
        donationService.listAll(),
        householdService.listAll(),
        donationCampaignService.listAll(),
      ]);
      setItems(allDonations);
      setHouseholds(households);
      setCampaigns(campaignList);
      setForm((current) => ({
        ...current,
        householdId: current.householdId || households[0]?.id || 0,
        donationCampaignId: current.donationCampaignId || campaignList[0]?.id || 0,
      }));
      const openCampaigns = campaignList.filter((c) => !c.status || c.status === 'OPEN');
      setRegisterForm((current) => ({
        ...current,
        campaignId: current.campaignId || openCampaigns[0]?.id || campaignList[0]?.id || 0,
        householdId: current.householdId || households[0]?.id || 0,
      }));
      setUnpaidCampaignId((current) => current || openCampaigns[0]?.id || campaignList[0]?.id || 0);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function saveRecord() {
    if (!amountConfirmed) {
      setError(t.pages.donations.confirmAmountError);
      return;
    }
    setError(null);
    try {
      const payload: DonationRequest = {
        householdId: Number(form.householdId),
        donationCampaignId: Number(form.donationCampaignId),
        amount: Number(form.amount),
        donationDate: form.donationDate ? form.donationDate : undefined,
      };
      if (editingId === null) {
        await donationService.create(payload);
      } else {
        await donationService.update(editingId, payload);
      }
      setEditingId(null);
      setAmountConfirmed(false);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function saveRegister() {
    if (!registerAmountConfirmed) {
      setError(t.pages.donations.confirmRegisteredError);
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await donationService.register(Number(registerForm.campaignId), {
        householdId: Number(registerForm.householdId),
        amountVnd: Math.round(Number(registerForm.amountVnd)),
      });
      setSuccess(t.pages.donations.registered);
      setRegisterAmountConfirmed(false);
      setRegisterOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function loadUnpaid() {
    if (!unpaidCampaignId) return;
    setError(null);
    try {
      setUnpaidItems(await donationService.listRegisteredUnpaid(unpaidCampaignId, {
        ...(unpaidFilters.apartmentNumber.trim() ? { apartmentNumber: unpaidFilters.apartmentNumber.trim() } : {}),
        ...(unpaidFilters.headName.trim() ? { headName: unpaidFilters.headName.trim() } : {}),
      }));
    } catch (err) {
      setUnpaidItems([]);
      setError(errorMessage(err));
    }
  }

  async function payDonation(id: number) {
    setError(null);
    setSuccess(null);
    try {
      await donationService.pay(id);
      setSuccess(t.pages.donations.cashRecorded);
      await Promise.all([reload(), loadUnpaid()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function cancelRegistration(id: number) {
    setError(null);
    setSuccess(null);
    try {
      await donationService.cancelRegistration(id);
      setSuccess(t.pages.donations.registrationCancelled);
      await Promise.all([reload(), loadUnpaid()]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setEditingId(null);
    setAmountConfirmed(false);
    setForm((current) => ({
      householdId: current.householdId || households[0]?.id || 0,
      donationCampaignId: current.donationCampaignId || campaigns[0]?.id || 0,
      amount: 0, donationDate: '',
    }));
    setFormOpen(true);
  }

  function closeRecordForm() {
    setEditingId(null);
    setAmountConfirmed(false);
    setFormOpen(false);
  }

  function openRegister() {
    setRegisterAmountConfirmed(false);
    setRegisterOpen(true);
  }

  function closeRegisterForm() {
    setRegisterAmountConfirmed(false);
    setRegisterOpen(false);
  }

  const cancelMenuItem = (): MenuProps['items'] => ([
    { key: 'cancel', label: t.pages.donations.cancelRegistrationMenu, danger: true },
  ]);
  const registrationLabel = (v: string | null | undefined): string =>
    (v === 'REGISTERED' ? t.pages.donations.statusRegistered : v ?? '');

  const openCampaigns = campaigns.filter((c) => !c.status || c.status === 'OPEN');

  return (
    <div>
      <PageHeader
        title={t.menu.donations}
        extra={
          <>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>{t.pages.donations.newDonation}</Button>
            <Button icon={<PlusOutlined />} onClick={openRegister}>{t.pages.donations.newRegistration}</Button>
          </>
        }
      />
      {error && !formOpen && !registerOpen && <Alert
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
        title={editingId === null ? t.pages.donations.recordTitle : t.pages.donations.editTitle}
        placement="right"
        open={formOpen}
        onClose={closeRecordForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeRecordForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' disabled={!amountConfirmed} onClick={() => void saveRecord()}>{editingId === null ? t.common.create : t.common.saveChanges}</Button>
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
        <Form layout="vertical" onFinish={() => void saveRecord()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>{t.pages.donations.divider}</Divider>
          <Field label={t.common.household}>
            <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.donations.campaign}>
            <AppSelect value={form.donationCampaignId} onChange={(e) => setForm({ ...form, donationCampaignId: Number(e.target.value) })} required>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.common.amount}>
            <Input type="number" step="1" min="0" value={form.amount} onChange={(e) => { setForm({ ...form, amount: Number(e.target.value) }); setAmountConfirmed(false); }} required />
          </Field>
          <Checkbox
            checked={amountConfirmed}
            onChange={(e) => setAmountConfirmed(e.target.checked)}
          >
            {t.pages.donations.confirmDonationAmount.replace('{amount}', Number(form.amount || 0).toLocaleString('vi-VN'))}
          </Checkbox>
          <Field label={t.common.date}>
            <AppDatePicker value={form.donationDate ?? ''} onChange={(e) => setForm({ ...form, donationDate: e.target.value })} />
          </Field>
        </Form>
      </Drawer>
      <Drawer
        title={t.pages.donations.registerTitle}
        placement="right"
        open={registerOpen}
        onClose={closeRegisterForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeRegisterForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' disabled={!registerAmountConfirmed} onClick={() => void saveRegister()}>{t.pages.donations.registerHouseholdBtn}</Button>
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
        <Form layout="vertical" onFinish={() => void saveRegister()} style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16
        }}>
          <Divider>{t.pages.donations.registerDivider}</Divider>
          <Field label={t.pages.donations.registerCampaign}>
            <AppSelect value={registerForm.campaignId} onChange={(e) => setRegisterForm({ ...registerForm, campaignId: Number(e.target.value) })} required>
              {openCampaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.donations.registerHousehold}>
            <AppSelect value={registerForm.householdId} onChange={(e) => setRegisterForm({ ...registerForm, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.donations.registeredAmount}>
            <Input
              type="number" step="1" min="0" value={registerForm.amountVnd}
              onChange={(e) => { setRegisterForm({ ...registerForm, amountVnd: e.target.value }); setRegisterAmountConfirmed(false); }}
              required
            />
          </Field>
          <Checkbox
            checked={registerAmountConfirmed}
            onChange={(e) => setRegisterAmountConfirmed(e.target.checked)}
          >
            {t.pages.donations.confirmRegisteredAmount.replace('{amount}', Number(registerForm.amountVnd || 0).toLocaleString('vi-VN'))}
          </Checkbox>
        </Form>
      </Drawer>
      <Tabs
        defaultActiveKey="donations"
        items={[
          {
            key: 'donations', label: t.pages.donations.donationsTab,
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'householdCode', label: t.common.household },
            { key: 'campaignName', label: t.pages.donations.campaign },
            { key: 'amount', label: t.common.amount },
            { key: 'donationDate', label: t.common.date },
            { key: 'registrationStatus', label: t.common.status, render: (r) => registrationLabel(r.registrationStatus) },
            { key: 'createdBy', label: t.pages.donations.recordedBy },
          ]}
          rows={items}
          onEdit={(row) => {
            setEditingId(row.id);
            setAmountConfirmed(false);
            setForm({
              householdId: row.householdId, donationCampaignId: row.donationCampaignId,
              amount: row.amount, donationDate: row.donationDate ?? '',
            });
            setFormOpen(true);
          }}
          onDelete={async (row) => {
            try {
              await donationService.remove(row.id);
              await reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
          extraActions={(row) => row.registrationStatus === 'REGISTERED' ? (
            <>
              <Button
                onClick={() => void payDonation(row.id)}
                htmlType='button'
                size='small'
                type='primary'>{t.pages.donations.recordCash}</Button>
              <Dropdown
                menu={{
                  items: cancelMenuItem(),
                  onClick: () => setPendingCancel({ id: row.id, householdCode: row.householdCode ?? '' }),
                }}
                trigger={['click']}
              >
                <Button size='small' htmlType='button'>{t.common.moreActions} <DownOutlined /></Button>
              </Dropdown>
            </>
          ) : null}
        />
      </Card>
            ),
          },
          {
            key: 'unpaid', label: t.pages.donations.unpaidTab,
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={t.pages.donations.unpaidCampaign}>
            <AppSelect value={unpaidCampaignId} onChange={(e) => setUnpaidCampaignId(Number(e.target.value))}>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.donations.unpaidApartmentNumber}>
            <Input value={unpaidFilters.apartmentNumber} onChange={(e) => setUnpaidFilters({ ...unpaidFilters, apartmentNumber: e.target.value })} />
          </Field>
          <Field label={t.pages.donations.unpaidHeadName}>
            <Input value={unpaidFilters.headName} onChange={(e) => setUnpaidFilters({ ...unpaidFilters, headName: e.target.value })} />
          </Field>
          <Button onClick={() => void loadUnpaid()} htmlType='button' type='primary'>{t.pages.donations.loadUnpaid}</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'householdCode', label: t.common.household },
            { key: 'apartmentNumber', label: t.common.apartment, render: (r) => r.apartmentNumber ?? '' },
            { key: 'campaignName', label: t.pages.donations.campaign },
            { key: 'amount', label: t.common.amount },
            { key: 'registrationStatus', label: t.common.status, render: (r) => registrationLabel(r.registrationStatus) },
          ]}
          rows={unpaidItems}
          extraActions={(row) => (
            <>
              <Button
                onClick={() => void payDonation(row.id)}
                htmlType='button'
                size='small'
                type='primary'>{t.pages.donations.recordCash}</Button>
              <Dropdown
                menu={{
                  items: cancelMenuItem(),
                  onClick: () => setPendingCancel({ id: row.id, householdCode: row.householdCode ?? '' }),
                }}
                trigger={['click']}
              >
                <Button size='small' htmlType='button'>{t.common.moreActions} <DownOutlined /></Button>
              </Dropdown>
            </>
          )}
        />
      </Card>
            ),
          },
        ]}
      />

      <Modal
        open={pendingCancel !== null}
        title={t.pages.donations.cancelRegistrationTitle}
        onOk={() => { const id = pendingCancel?.id; setPendingCancel(null); if (id != null) void cancelRegistration(id); }}
        onCancel={() => setPendingCancel(null)}
        okText={t.pages.donations.confirmCancellation}
        okType="danger"
        cancelText={t.common.cancel}
        destroyOnHidden
      >
        <Typography.Text>
          {t.pages.donations.cancelBody}{pendingCancel?.householdCode ? t.pages.donations.cancelBodyOf.replace('{code}', pendingCancel.householdCode) : ''}?
        </Typography.Text>
      </Modal>
    </div>
  );
}
