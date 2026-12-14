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
      setError('Please confirm the donation amount before saving');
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
      setError('Please confirm the registered amount before saving');
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await donationService.register(Number(registerForm.campaignId), {
        householdId: Number(registerForm.householdId),
        amountVnd: Math.round(Number(registerForm.amountVnd)),
      });
      setSuccess('Household registered for the campaign.');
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
      setSuccess('Cash payment recorded for the registered donation.');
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
      setSuccess('Donation registration cancelled.');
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
    { key: 'cancel', label: 'Cancel registration', danger: true },
  ]);

  const openCampaigns = campaigns.filter((c) => !c.status || c.status === 'OPEN');

  return (
    <div>
      <PageHeader
        title="Donations"
        extra={
          <>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>New donation</Button>
            <Button icon={<PlusOutlined />} onClick={openRegister}>New registration</Button>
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
        title={editingId === null ? 'Record donation' : 'Edit donation'}
        placement="right"
        open={formOpen}
        onClose={closeRecordForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeRecordForm} htmlType='button'>Cancel</Button>
            <Button type='primary' disabled={!amountConfirmed} onClick={() => void saveRecord()}>{editingId === null ? 'Create' : 'Save changes'}</Button>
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
          <Divider>Donation</Divider>
          <Field label="Household">
            <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="Campaign">
            <AppSelect value={form.donationCampaignId} onChange={(e) => setForm({ ...form, donationCampaignId: Number(e.target.value) })} required>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Field label="Amount">
            <Input type="number" step="1" min="0" value={form.amount} onChange={(e) => { setForm({ ...form, amount: Number(e.target.value) }); setAmountConfirmed(false); }} required />
          </Field>
          <Checkbox
            checked={amountConfirmed}
            onChange={(e) => setAmountConfirmed(e.target.checked)}
          >
            I confirm the donation amount of {Number(form.amount || 0).toLocaleString('vi-VN')} VND
          </Checkbox>
          <Field label="Date">
            <AppDatePicker value={form.donationDate ?? ''} onChange={(e) => setForm({ ...form, donationDate: e.target.value })} />
          </Field>
        </Form>
      </Drawer>
      <Drawer
        title="Register household for a campaign"
        placement="right"
        open={registerOpen}
        onClose={closeRegisterForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeRegisterForm} htmlType='button'>Cancel</Button>
            <Button type='primary' disabled={!registerAmountConfirmed} onClick={() => void saveRegister()}>Register household</Button>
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
          <Divider>Registration</Divider>
          <Field label="Register campaign">
            <AppSelect value={registerForm.campaignId} onChange={(e) => setRegisterForm({ ...registerForm, campaignId: Number(e.target.value) })} required>
              {openCampaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Field label="Register household">
            <AppSelect value={registerForm.householdId} onChange={(e) => setRegisterForm({ ...registerForm, householdId: Number(e.target.value) })} required>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="Registered amount">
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
            I confirm the registered amount of {Number(registerForm.amountVnd || 0).toLocaleString('vi-VN')} VND
          </Checkbox>
        </Form>
      </Drawer>
      <Tabs
        defaultActiveKey="donations"
        items={[
          {
            key: 'donations', label: 'Donations',
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Household' },
            { key: 'campaignName', label: 'Campaign' },
            { key: 'amount', label: 'Amount' },
            { key: 'donationDate', label: 'Date' },
            { key: 'registrationStatus', label: 'Status', render: (r) => r.registrationStatus ?? '' },
            { key: 'createdBy', label: 'Recorded by' },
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
                type='primary'>Record cash payment</Button>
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
            key: 'unpaid', label: 'Registered but unpaid',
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
          <Field label="Unpaid campaign">
            <AppSelect value={unpaidCampaignId} onChange={(e) => setUnpaidCampaignId(Number(e.target.value))}>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AppSelect>
          </Field>
          <Field label="Unpaid apartment number">
            <Input value={unpaidFilters.apartmentNumber} onChange={(e) => setUnpaidFilters({ ...unpaidFilters, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Unpaid head name">
            <Input value={unpaidFilters.headName} onChange={(e) => setUnpaidFilters({ ...unpaidFilters, headName: e.target.value })} />
          </Field>
          <Button onClick={() => void loadUnpaid()} htmlType='button' type='primary'>Load registered unpaid</Button>
        </div>
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Household' },
            { key: 'apartmentNumber', label: 'Apartment', render: (r) => r.apartmentNumber ?? '' },
            { key: 'campaignName', label: 'Campaign' },
            { key: 'amount', label: 'Amount' },
            { key: 'registrationStatus', label: 'Status', render: (r) => r.registrationStatus ?? '' },
          ]}
          rows={unpaidItems}
          extraActions={(row) => (
            <>
              <Button
                onClick={() => void payDonation(row.id)}
                htmlType='button'
                size='small'
                type='primary'>Record cash payment</Button>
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
        title="Cancel registration"
        onOk={() => { const id = pendingCancel?.id; setPendingCancel(null); if (id != null) void cancelRegistration(id); }}
        onCancel={() => setPendingCancel(null)}
        okText="Confirm cancellation"
        okType="danger"
        cancelText="Cancel"
        destroyOnHidden
      >
        <Typography.Text>
          Cancel the donation registration{pendingCancel?.householdCode ? ` of household ${pendingCancel.householdCode}` : ''}?
        </Typography.Text>
      </Modal>
    </div>
  );
}
