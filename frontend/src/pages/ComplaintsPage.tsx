import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { complaintService } from '../services/complaint.service';
import { authService } from '../services/auth.service';
import { errorMessage } from '../services/api';
import type { Complaint, ComplaintType } from '../types/domain';
import { COMPLAINT_STATUSES, COMPLAINT_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Descriptions, Drawer, Flex, Form, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  return value.length === 16 ? `${value}:00` : value;
}

function formatDateTime(value: string | null | undefined): string {
  return value ? value.replace('T', ' ').slice(0, 16) : '—';
}

const EMPTY_MINE = { title: '', from: '', to: '', type: '', status: '' };
const EMPTY_ADMIN = { status: '', type: '', title: '', from: '', to: '', apartmentNumber: '', headName: '' };

export default function ComplaintsPage() {
  const { t } = useLocale();
  const C = t.pages.complaints;
  const complaintTypeLabel = (v: string): string =>
    (v === 'COMPLAINT' ? C.typeComplaint : v === 'SUGGESTION' ? C.typeSuggestion : `${t.common.unknown} (${v})`);
  const complaintStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      NOT_RECEIVED: C.statusNotReceived, RECEIVED: C.statusReceived, PROCESSED: C.statusProcessed,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const householdLabelOf = (row: Complaint): string =>
    row.householdLabel?.trim() ? row.householdLabel : C.householdUnknown;

  const { isAdmin: adminMode } = useAuth();
  const [items, setItems] = useState<Complaint[]>([]);
  const [detail, setDetail] = useState<Complaint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [submitForm] = Form.useForm();
  const [mineFilters, setMineFilters] = useState(EMPTY_MINE);
  const [appliedMine, setAppliedMine] = useState(EMPTY_MINE);
  const [adminFilters, setAdminFilters] = useState(EMPTY_ADMIN);
  const [appliedAdmin, setAppliedAdmin] = useState(EMPTY_ADMIN);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<{ complaint: Complaint; detail: Complaint | null } | null>(null);
  const [processingResponse, setProcessingResponse] = useState('');
  const [responseChecked, setResponseChecked] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [submitChecked, setSubmitChecked] = useState(false);
  const [sendingHousehold, setSendingHousehold] = useState('');

  const reloadMine = useCallback(async (applied = appliedMine) => {
    setError(null);
    setDetail(null);
    try {
      setItems(await complaintService.listMine({
        ...(applied.title.trim() ? { title: applied.title.trim() } : {}),
        ...(applied.type ? { type: applied.type } : {}),
        ...(applied.status ? { status: applied.status } : {}),
        ...(toIso(applied.from) ? { from: toIso(applied.from) } : {}),
        ...(toIso(applied.to) ? { to: toIso(applied.to) } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [appliedMine]);

  const reloadAdmin = useCallback(async () => {
    setError(null);
    setDetail(null);
    try {
      setItems(await complaintService.listForAdmin({
        ...(appliedAdmin.status ? { status: appliedAdmin.status } : {}),
        ...(appliedAdmin.type ? { type: appliedAdmin.type } : {}),
        ...(appliedAdmin.title.trim() ? { title: appliedAdmin.title.trim() } : {}),
        ...(toIso(appliedAdmin.from) ? { from: toIso(appliedAdmin.from) } : {}),
        ...(toIso(appliedAdmin.to) ? { to: toIso(appliedAdmin.to) } : {}),
        ...(appliedAdmin.apartmentNumber.trim() ? { apartmentNumber: appliedAdmin.apartmentNumber.trim() } : {}),
        ...(appliedAdmin.headName.trim() ? { headName: appliedAdmin.headName.trim() } : {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [appliedAdmin]);

  useEffect(() => {
    if (adminMode) {
      void reloadAdmin();
    } else {
      void reloadMine();
    }
  }, [adminMode, reloadAdmin, reloadMine]);

  // Hộ gửi suy từ tài khoản (chỉ đối chiếu, không cho chọn hộ khác) — UC054 bước 2.
  useEffect(() => {
    if (adminMode || !formOpen) return;
    let cancelled = false;
    (async () => {
      try {
        if (typeof authService.getMe !== 'function') return;
        const me = await authService.getMe();
        if (!cancelled) {
          setSendingHousehold([me.apartmentNumber ?? '', me.residentFullName ?? me.name ?? ''].filter(Boolean).join(' · ') || C.householdUnknown);
        }
      } catch {
        if (!cancelled) setSendingHousehold(C.householdUnknown);
      }
    })();
    return () => { cancelled = true; };
  }, [adminMode, formOpen, C.householdUnknown]);

  function validateRange(from: string, to: string): boolean {
    if (from && to && to < from) {
      setRangeError(C.rangeInvalidError);
      return false;
    }
    setRangeError(null);
    return true;
  }

  function applyMineFilters() {
    if (!validateRange(mineFilters.from, mineFilters.to)) return;
    setAppliedMine(mineFilters);
  }

  function applyAdminFilters() {
    if (!validateRange(adminFilters.from, adminFilters.to)) return;
    setAppliedAdmin(adminFilters);
  }

  async function checkSubmit() {
    try {
      const values = await submitForm.validateFields();
      if (!values.content?.trim() || !values.title?.trim()) return;
      setSubmitChecked(true);
    } catch {
      setSubmitChecked(false);
    }
  }

  async function onSubmit(values: { type: ComplaintType; title: string; content: string }) {
    setError(null);
    setSuccess(null);
    setBusyAction('submit');
    try {
      await complaintService.submit({
        type: values.type, title: values.title.trim(), content: values.content.trim(),
      });
      setSuccess(C.submitted);
      submitForm.resetFields();
      setSubmitChecked(false);
      setFormOpen(false);
      setMineFilters(EMPTY_MINE);
      setAppliedMine(EMPTY_MINE);
      await reloadMine(EMPTY_MINE);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function onReceive(complaint: Complaint) {
    setError(null);
    setSuccess(null);
    setBusyAction(`receive-${complaint.id}`);
    try {
      await complaintService.receive(complaint.id);
      setSuccess(C.received);
      await reloadAdmin();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function openProcessing(complaint: Complaint) {
    setModalError(null);
    setProcessingResponse('');
    setResponseChecked(false);
    setProcessing({ complaint, detail: complaint });
    try {
      const loaded = await complaintService.getForAdmin(complaint.id);
      setProcessing((current) => (current && current.complaint.id === complaint.id ? { ...current, detail: loaded } : current));
    } catch (err) {
      setModalError(errorMessage(err));
    }
  }

  function checkResponse() {
    setModalError(null);
    if (!processingResponse.trim()) {
      setModalError(C.processingResponse);
      setResponseChecked(false);
      return;
    }
    setResponseChecked(true);
  }

  async function onProcess() {
    if (!processing) return;
    setModalError(null);
    setSuccess(null);
    setBusyAction('process');
    try {
      await complaintService.process(processing.complaint.id, { response: processingResponse.trim() });
      setSuccess(C.processed);
      setProcessing(null);
      setProcessingResponse('');
      setResponseChecked(false);
      await reloadAdmin();
    } catch (err) {
      setModalError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function onView(complaint: Complaint) {
    setError(null);
    try {
      setDetail(adminMode ? await complaintService.getForAdmin(complaint.id) : await complaintService.getMine(complaint.id));
    } catch (err) {
      setDetail(null);
      setError(errorMessage(err));
      if (adminMode) await reloadAdmin();
      else await reloadMine();
    }
  }

  const columns = [
    { key: 'title', label: C.titleCol },
    { key: 'type', label: t.common.type, render: (r: Complaint) => complaintTypeLabel(r.type) },
    { key: 'householdLabel', label: t.common.household, render: (r: Complaint) => householdLabelOf(r) },
    { key: 'status', label: t.common.status, render: (r: Complaint) => complaintStatusLabel(r.status) },
    { key: 'submittedAt', label: C.submittedAt, render: (r: Complaint) => formatDateTime(r.submittedAt) },
    { key: 'submittedBy', label: C.submittedBy, render: (r: Complaint) => r.submittedBy ?? '' },
  ];

  const detailDescriptions = detail && (
    <Descriptions bordered column={1} size="small">
      <Descriptions.Item label={t.common.type}>{complaintTypeLabel(detail.type)}</Descriptions.Item>
      <Descriptions.Item label={t.common.status}>{complaintStatusLabel(detail.status)}</Descriptions.Item>
      <Descriptions.Item label={t.common.household}>{householdLabelOf(detail)}</Descriptions.Item>
      <Descriptions.Item label={C.submittedAt}>{formatDateTime(detail.submittedAt)}</Descriptions.Item>
      <Descriptions.Item label={C.receivedAtWord}>{formatDateTime(detail.receivedAt)}{detail.receivedBy ? ` · ${detail.receivedBy}` : ''}</Descriptions.Item>
      <Descriptions.Item label={C.processedAtWord}>{formatDateTime(detail.processedAt)}{detail.processedBy ? ` · ${detail.processedBy}` : ''}</Descriptions.Item>
      <Descriptions.Item label={C.complaintContent}>{detail.content}</Descriptions.Item>
      {detail.response && <Descriptions.Item label={C.response}>{detail.response}</Descriptions.Item>}
    </Descriptions>
  );

  const filterCard = (isAdminView: boolean) => (
    <Card style={{ marginBottom: 18 }}>
      <Flex gap={12} align="flex-end" wrap="wrap">
        <div style={{ minWidth: 160 }}>
          <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{C.filterType}</Typography.Text>
          <AppSelect
            aria-label={C.filterType}
            value={isAdminView ? adminFilters.type : mineFilters.type}
            onChange={(e) => (isAdminView
              ? setAdminFilters({ ...adminFilters, type: e.target.value })
              : setMineFilters({ ...mineFilters, type: e.target.value }))}
          >
            <option value="">{C.allTypes}</option>
            {COMPLAINT_TYPES.map((ct) => <option key={ct} value={ct}>{complaintTypeLabel(ct)}</option>)}
          </AppSelect>
        </div>
        <div style={{ minWidth: 170 }}>
          <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{C.filterStatus}</Typography.Text>
          <AppSelect
            aria-label={C.filterStatus}
            value={isAdminView ? adminFilters.status : mineFilters.status}
            onChange={(e) => (isAdminView
              ? setAdminFilters({ ...adminFilters, status: e.target.value })
              : setMineFilters({ ...mineFilters, status: e.target.value }))}
          >
            <option value="">{C.allStatuses}</option>
            {COMPLAINT_STATUSES.map((st) => <option key={st} value={st}>{complaintStatusLabel(st)}</option>)}
          </AppSelect>
        </div>
        <Field label={C.filterTitle}>
          <Input
            value={isAdminView ? adminFilters.title : mineFilters.title}
            onChange={(e) => (isAdminView
              ? setAdminFilters({ ...adminFilters, title: e.target.value })
              : setMineFilters({ ...mineFilters, title: e.target.value }))}
          />
        </Field>
        <Field label={C.from}>
          <AppDatePicker picker="datetime" value={isAdminView ? adminFilters.from : mineFilters.from} onChange={(e) => (isAdminView
            ? setAdminFilters({ ...adminFilters, from: e.target.value })
            : setMineFilters({ ...mineFilters, from: e.target.value }))} />
        </Field>
        <Field label={C.to}>
          <AppDatePicker picker="datetime" value={isAdminView ? adminFilters.to : mineFilters.to} onChange={(e) => (isAdminView
            ? setAdminFilters({ ...adminFilters, to: e.target.value })
            : setMineFilters({ ...mineFilters, to: e.target.value }))} />
        </Field>
        {isAdminView && (
          <>
            <Field label={C.apartmentNumber}>
              <Input value={adminFilters.apartmentNumber} onChange={(e) => setAdminFilters({ ...adminFilters, apartmentNumber: e.target.value })} />
            </Field>
            <Field label={C.headName}>
              <Input value={adminFilters.headName} onChange={(e) => setAdminFilters({ ...adminFilters, headName: e.target.value })} />
            </Field>
          </>
        )}
        <Button onClick={isAdminView ? applyAdminFilters : applyMineFilters} htmlType="button" type="primary">
          {isAdminView ? C.searchComplaints : C.searchMine}
        </Button>
      </Flex>
      {rangeError && <Alert type="error" showIcon style={{ marginTop: 12 }} title={rangeError} />}
    </Card>
  );

  if (!adminMode) {
    return (
      <div>
        <PageHeader
          title={C.myTitle}
          extra={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setFormOpen(true)}>
              {C.newComplaint}
            </Button>
          }
        />
        {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
        <Drawer
          title={C.submitTitle}
          placement="right"
          size={640}
          open={formOpen}
          onClose={() => { setFormOpen(false); setSubmitChecked(false); }}
          destroyOnHidden
          footer={
            <Flex justify="space-between">
              <Button onClick={() => { setFormOpen(false); setSubmitChecked(false); }} htmlType="button">{t.common.cancel}</Button>
              {!submitChecked ? (
                <Button type="primary" onClick={() => void checkSubmit()}>{C.checkComplaint}</Button>
              ) : (
                <Flex gap={8}>
                  <Button type="primary" loading={busyAction === 'submit'} disabled={busyAction === 'submit'} onClick={() => submitForm.submit()}>{C.submitComplaint}</Button>
                  <Button onClick={() => setSubmitChecked(false)} htmlType="button">{t.common.back}</Button>
                </Flex>
              )}
            </Flex>
          }
        >
          {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
          <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
            {C.sendingHousehold}: {sendingHousehold || C.householdUnknown}
          </Typography.Text>
          <Form
            form={submitForm}
            name="submitComplaint"
            layout="vertical"
            initialValues={{ type: 'COMPLAINT' }}
            onFinish={(v) => void onSubmit(v)}
            onValuesChange={() => setSubmitChecked(false)}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <Form.Item label={C.complaintType} name="type" rules={[{ required: true, message: C.complaintType }]}>
              <AppSelect>
                {COMPLAINT_TYPES.map((ct) => <option key={ct} value={ct}>{complaintTypeLabel(ct)}</option>)}
              </AppSelect>
            </Form.Item>
            <Form.Item label={C.complaintTitle} name="title" rules={[{ required: true, message: C.complaintTitle }]}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item label={C.complaintContent} name="content" rules={[{ required: true, message: C.complaintContent }]}>
              <Input.TextArea rows={8} maxLength={5000} />
            </Form.Item>
          </Form>
          {submitChecked && (
            <Alert type="info" showIcon style={{ marginTop: 16 }} title={C.checkComplaintHint} />
          )}
        </Drawer>
        {filterCard(false)}
        <Card style={{ marginBottom: 18 }}>
          <ResourceTable
            columns={columns}
            rows={items}
            extraActions={(row) => (
              <Button onClick={() => void onView(row)} htmlType="button" size="small">{C.viewComplaint}</Button>
            )}
          />
        </Card>
        <Drawer
          title={detail?.title ?? ''}
          placement="right"
          size={640}
          open={detail !== null}
          onClose={() => setDetail(null)}
          destroyOnHidden
        >
          {detailDescriptions}
        </Drawer>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={t.menu.complaints} />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
      {processing && (
        <Modal
          open
          title={C.processTitle.replace('{title}', processing.complaint.title)}
          onCancel={() => setProcessing(null)}
          footer={null}
          destroyOnHidden
          width={720}
        >
          {modalError && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={modalError} />}
          {processing.detail && (
            <Descriptions bordered column={1} size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.type}>{complaintTypeLabel(processing.detail.type)}</Descriptions.Item>
              <Descriptions.Item label={t.common.household}>{householdLabelOf(processing.detail)}</Descriptions.Item>
              <Descriptions.Item label={C.submittedAt}>{formatDateTime(processing.detail.submittedAt)}</Descriptions.Item>
              <Descriptions.Item label={t.common.status}>{complaintStatusLabel(processing.detail.status)}</Descriptions.Item>
              <Descriptions.Item label={C.complaintContent}>{processing.detail.content}</Descriptions.Item>
            </Descriptions>
          )}
          <Field label={C.processingResponse} error={!processingResponse.trim() && responseChecked === false && modalError === C.processingResponse ? C.processingResponse : undefined}>
            <Input.TextArea
              rows={6}
              maxLength={5000}
              value={processingResponse}
              onChange={(e) => { setProcessingResponse(e.target.value); setResponseChecked(false); setModalError(null); }}
            />
          </Field>
          {responseChecked && <Alert type="success" showIcon style={{ marginBottom: 12 }} title={C.responseReady} />}
          <Flex gap={8} style={{ marginTop: 12 }}>
            {!responseChecked ? (
              <Button type="primary" onClick={checkResponse}>{C.checkResponse}</Button>
            ) : (
              <Button type="primary" loading={busyAction === 'process'} disabled={busyAction === 'process'} onClick={() => void onProcess()}>{C.saveResponse}</Button>
            )}
            <Button onClick={() => setProcessing(null)} htmlType="button">{t.common.cancel}</Button>
          </Flex>
        </Modal>
      )}
      {filterCard(true)}
      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          columns={columns}
          rows={items}
          extraActions={(row) => (
            <>
              <Button onClick={() => void onView(row)} htmlType="button" size="small">{C.viewComplaint}</Button>
              {row.status === 'NOT_RECEIVED' && (
                <Button
                  onClick={() => void onReceive(row)}
                  htmlType="button"
                  size="small"
                  type="primary"
                  loading={busyAction === `receive-${row.id}`}
                  disabled={busyAction !== null}
                >
                  {C.receiveComplaint}
                </Button>
              )}
              {row.status === 'RECEIVED' && (
                <Button onClick={() => void openProcessing(row)} htmlType="button" size="small" type="primary">
                  {C.processComplaint}
                </Button>
              )}
            </>
          )}
        />
      </Card>
      <Drawer
        title={detail?.title ?? ''}
        placement="right"
        size={640}
        open={detail !== null}
        onClose={() => setDetail(null)}
        destroyOnHidden
      >
        {detailDescriptions}
      </Drawer>
    </div>
  );
}
