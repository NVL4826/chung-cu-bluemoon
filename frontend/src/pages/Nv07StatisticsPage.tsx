import { useCallback, useEffect, useState } from 'react';
import { nv07StatisticsService } from '../services/nv07Statistics.service';
import { feeBatchService } from '../services/feeBatch.service';
import { feeTypeService } from '../services/fee.service';
import { householdService } from '../services/household.service';
import { donationTypeService } from '../services/donation.service';
import { errorMessage } from '../services/api';

import type {
  DonationType,
  FeeBatch,
  FeeType,
  Household,
  Nv07DonationCampaignOption,
  Nv07DonationStatsView,
  Nv07HouseholdCountView,
  Nv07HouseholdQueryView,
  Nv07OverdueView,
  Nv07ParkingHouseholdsView,
  Nv07ParkingStatsView,
  Nv07TypeSummaryView,
} from '../types/domain';

import { VEHICLE_TYPES } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Input, Radio, Typography, Table, Tabs } from 'antd';
import { formatMoneyVnd, formatPercent, todayIso } from '../i18n/labels';

/**
 * Thống kê NV07 (UC057-062) chỉ Ban quản trị: theo hộ/loại trong đợt thu, đếm hộ tại
 * ngày chốt, danh sách quá hạn, đóng góp theo đợt (đào xuống dòng có recordedAt) và
 * gửi xe (tổng quan + đào xuống theo loại xe).
 */
export default function Nv07StatisticsPage() {
  const { t, locale } = useLocale();
  const S = t.pages.nv07;
  const vnd = (value: number) => formatMoneyVnd(value, locale);
  const vehicleTypeLabel = (v: string): string =>
    (v === 'MOTORBIKE' ? t.pages.vehicles.typeMotorbike : v === 'CAR' ? t.pages.vehicles.typeCar : `${t.common.unknown} (${v})`);
  const householdStatusLabel = (v: string): string => {
    const map: Record<string, string> = {
      PAID: S.paidInFullOpt, PARTIALLY_PAID: S.partiallyPaidOpt, NOT_PAID: S.nothingPaidOpt,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const batchStatusLabel = (v: string): string => {
    const B = t.pages.feeBatches;
    const map: Record<string, string> = {
      DRAFT: B.codeDraft, ISSUED: B.codeIssued, CLOSED: B.codeClosed, DRAFT_CANCELLED: B.codeDraftCancelled,
    };
    return map[v] ?? `${t.common.unknown} (${v})`;
  };
  const campaignStatusLabel = (option: Nv07DonationCampaignOption): string => {
    if (option.closedByTime) return S.closedTimeEnded;
    const C = t.pages.donationCampaigns;
    const map: Record<string, string> = {
      OPEN: C.codeOpen, CLOSED: C.codeClosed, DRAFT: C.codeDraft, DRAFT_CANCELLED: C.codeDraftCancelled,
    };
    return map[option.displayStatus ?? ''] ?? `${t.common.unknown} (${option.displayStatus ?? ''})`;
  };
  const householdOptionLabel = (h: Household): string =>
    [h.householdCode, h.apartmentNumber ?? '', h.headName ?? ''].filter(Boolean).join(' · ');
  const itemStatusLabel = (item: { outstandingVnd: number; voided?: boolean; replaced?: boolean }): string => {
    if (item.replaced || item.voided) return S.replacedMark;
    return item.outstandingVnd > 0 ? S.itemUnpaid : S.itemPaid;
  };
  const [batches, setBatches] = useState<FeeBatch[]>([]);
  const [feeTypes, setFeeTypes] = useState<FeeType[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [batchId, setBatchId] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [queryForm, setQueryForm] = useState({
    householdId: 0, feeTypeId: 0, status: '', apartmentNumber: '', headName: '',
  });
  const [householdView, setHouseholdView] = useState<Nv07HouseholdQueryView | null>(null);
  const [typeView, setTypeView] = useState<Nv07TypeSummaryView | null>(null);
  const [countsView, setCountsView] = useState<Nv07HouseholdCountView | null>(null);
  const [countsCutoff, setCountsCutoff] = useState(() => todayIso());
  const [overdueForm, setOverdueForm] = useState({
    cutoffDate: todayIso(), overdueOnly: false, householdId: 0, feeTypeId: 0,
  });
  const [activeTab, setActiveTab] = useState('households');
  const [overdueView, setOverdueView] = useState<Nv07OverdueView | null>(null);

  const [donationTypes, setDonationTypes] = useState<DonationType[]>([]);
  const [donationFilter, setDonationFilter] = useState({ donationTypeId: 0, from: '', to: '' });
  const [campaignOptions, setCampaignOptions] = useState<Nv07DonationCampaignOption[]>([]);
  const [donationView, setDonationView] = useState<Nv07DonationStatsView | null>(null);

  const [parkingView, setParkingView] = useState<Nv07ParkingStatsView | null>(null);
  const [parkingHouseholdsView, setParkingHouseholdsView] = useState<Nv07ParkingHouseholdsView | null>(null);
  const [drillType, setDrillType] = useState('');

  const loadReferenceData = useCallback(async () => {
    setError(null);
    try {
      const [batchList, feeTypeList, householdList, donationTypeList] = await Promise.all([
        feeBatchService.list(),
        feeTypeService.listAll().catch(() => [] as FeeType[]),
        householdService.listAll().catch(() => [] as Household[]),
        donationTypeService.listActive().catch(() => [] as DonationType[]),
      ]);
      setBatches(batchList);
      setFeeTypes(feeTypeList);
      setHouseholds(householdList);
      setDonationTypes(donationTypeList);
      setBatchId((current) => current || batchList[0]?.id || 0);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  // UC060 bước 2: danh sách đợt đóng góp hiện sẵn khi mở trang; bộ lọc chỉ thu hẹp.
  useEffect(() => {
    void run(async () => {
      setCampaignOptions(await nv07StatisticsService.donationCampaignOptions({}));
    });
    // Chỉ tải lần đầu — nút tải lại theo bộ lọc ở tab Đóng góp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function loadHouseholdQuery() {
    if (!batchId) return;
    await run(async () => {
      setHouseholdView(await nv07StatisticsService.householdQuery(batchId, {
        ...(queryForm.householdId ? { householdId: queryForm.householdId } : {}),
        ...(queryForm.feeTypeId ? { feeTypeId: queryForm.feeTypeId } : {}),
        ...(queryForm.status ? { status: queryForm.status } : {}),
        ...(queryForm.apartmentNumber.trim() ? { apartmentNumber: queryForm.apartmentNumber.trim() } : {}),
        ...(queryForm.headName.trim() ? { headName: queryForm.headName.trim() } : {}),
      }));
    });
  }

  async function loadTypeSummary() {
    if (!batchId) return;
    await run(async () => {
      setTypeView(await nv07StatisticsService.typeSummary(batchId));
    });
  }

  async function loadCounts() {
    if (!batchId) return;
    if (!countsCutoff.trim()) {
      setError(S.cutoffRequired);
      return;
    }
    await run(async () => {
      setCountsView(await nv07StatisticsService.householdCounts(batchId, countsCutoff.trim()));
    });
  }

  async function loadHouseholdDetail(householdId: number) {
    if (!batchId) return;
    await run(async () => {
      setHouseholdView(await nv07StatisticsService.householdQuery(batchId, {
        householdId,
        ...(queryForm.feeTypeId ? { feeTypeId: queryForm.feeTypeId } : {}),
        ...(queryForm.status ? { status: queryForm.status } : {}),
        ...(queryForm.apartmentNumber.trim() ? { apartmentNumber: queryForm.apartmentNumber.trim() } : {}),
        ...(queryForm.headName.trim() ? { headName: queryForm.headName.trim() } : {}),
      }));
    });
  }

  async function loadOverdue() {
    if (!batchId) return;
    if (overdueForm.overdueOnly && !overdueForm.cutoffDate.trim()) {
      setError(S.cutoffRequired);
      return;
    }
    await run(async () => {
      setOverdueView(await nv07StatisticsService.overdueHouseholds(batchId, {
        ...(overdueForm.cutoffDate ? { cutoffDate: overdueForm.cutoffDate } : {}),
        overdueOnly: overdueForm.overdueOnly,
        ...(overdueForm.householdId ? { householdId: overdueForm.householdId } : {}),
        ...(overdueForm.feeTypeId ? { feeTypeId: overdueForm.feeTypeId } : {}),
      }));
    });
  }

  async function loadCampaignOptions() {
    await run(async () => {
      setCampaignOptions(await nv07StatisticsService.donationCampaignOptions({
        ...(donationFilter.donationTypeId ? { donationTypeId: donationFilter.donationTypeId } : {}),
        ...(donationFilter.from ? { from: donationFilter.from } : {}),
        ...(donationFilter.to ? { to: donationFilter.to } : {}),
      }));
    });
  }

  async function loadDonationStats(campaignId: number) {
    await run(async () => {
      setDonationView(await nv07StatisticsService.donationStats(campaignId, true));
    });
  }

  async function loadParkingStats() {
    await run(async () => {
      setParkingView(await nv07StatisticsService.parkingStats());
    });
  }

  async function loadParkingHouseholds(typeOverride?: string) {
    const targetType = typeOverride ?? drillType;
    await run(async () => {
      setParkingHouseholdsView(await nv07StatisticsService.parkingHouseholds(targetType || undefined));
    });
  }

  return (
    <div>
      <PageHeader
        title={t.menu.feeParkingStatistics}
        extra={
          (activeTab === 'households' || activeTab === 'by-type' || activeTab === 'counts' || activeTab === 'overdue') ? (
            <Field label={S.feeBatch}>
              <AppSelect value={batchId || undefined} placeholder={S.selectFeeBatch} onChange={(e) => setBatchId(Number(e.target.value))}>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {S.batchOptionMeta.replace('{name}', b.name).replace('{period}', b.period ?? '').replace('{status}', batchStatusLabel(b.status))}
                  </option>
                ))}
              </AppSelect>
            </Field>
          ) : undefined
        }
      />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'households', label: t.pages.nv07.tabHouseholds,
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
          <Field label={S.householdFilter}>
            <AppSelect value={queryForm.householdId} onChange={(e) => setQueryForm({ ...queryForm, householdId: Number(e.target.value) })}>
              <option value={0}>{S.allHouseholds}</option>
              {households.map((h) => <option key={h.id} value={h.id}>{householdOptionLabel(h)}</option>)}
            </AppSelect>
          </Field>
          <Field label={S.feeTypeFilter}>
            <AppSelect value={queryForm.feeTypeId} onChange={(e) => setQueryForm({ ...queryForm, feeTypeId: Number(e.target.value) })}>
              <option value={0}>{S.allFeeTypes}</option>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
          <Field label={S.statusFilter}>
            <AppSelect value={queryForm.status} onChange={(e) => setQueryForm({ ...queryForm, status: e.target.value })}>
              <option value="">{S.allStatuses}</option>
              <option value="PAID">{S.paidInFullOpt}</option>
              <option value="PARTIALLY_PAID">{S.partiallyPaidOpt}</option>
              <option value="NOT_PAID">{S.nothingPaidOpt}</option>
            </AppSelect>
          </Field>
          <Field label={S.apartmentNumberFilter}>
            <Input value={queryForm.apartmentNumber} onChange={(e) => setQueryForm({ ...queryForm, apartmentNumber: e.target.value })} />
          </Field>
          <Field label={t.pages.nv07.headNameFilter}>
            <Input value={queryForm.headName} onChange={(e) => setQueryForm({ ...queryForm, headName: e.target.value })} />
          </Field>
          <Button onClick={() => void loadHouseholdQuery()} htmlType='button' type='primary'>{t.pages.nv07.queryHouseholds}</Button>
        </div>
        {householdView && (
          <>
            <Typography.Text type='secondary' style={{ display: 'block' }}>
              {S.viewedAtLabel}: {householdView.viewedAt}
            </Typography.Text>
            <Typography.Text type='secondary' style={{ display: 'block' }}>
              {t.pages.nv07.batchTotalsLong} — {t.pages.nv07.required}: {vnd(householdView.batchRequiredVnd)} · {t.pages.nv07.paidWord}: {vnd(householdView.batchPaidVnd)}{' '}
              · {t.pages.nv07.outstanding}: {vnd(householdView.batchOutstandingVnd)}
            </Typography.Text>
            <Typography.Text type='secondary' style={{ display: 'block', marginBottom: 12 }}>
              {t.pages.nv07.listedLong} — {t.pages.nv07.required}: {vnd(householdView.listedRequiredVnd)} · {t.pages.nv07.paidWord}: {vnd(householdView.listedPaidVnd)}{' '}
              · {t.pages.nv07.outstanding}: {vnd(householdView.listedOutstandingVnd)}
            </Typography.Text>
            <Table
              columns={[{
                title: t.common.apartment,
                key: 'c0',
                render: (_, row) => <>{row.apartmentNumber}</>
              }, {
                title: t.pages.nv07.headOfHousehold,
                key: 'c1',
                render: (_, row) => <>{row.headName}</>
              }, {
                title: t.pages.nv07.required,
                key: 'c2',
                render: (_, row) => <>{vnd(row.requiredVnd)}</>
              }, {
                title: t.pages.nv07.paidWord,
                key: 'c3',
                render: (_, row) => <>{vnd(row.paidVnd)}</>
              }, {
                title: t.pages.nv07.outstanding,
                key: 'c4',
                render: (_, row) => <>{vnd(row.outstandingVnd)}</>
              }, {
                title: queryForm.feeTypeId ? S.statusColFiltered : S.statusColBatch,
                key: 'c5',
                render: (_, row) => <>{householdStatusLabel(row.status)}</>
              }, {
                title: t.common.actions,
                key: 'c6',
                render: (_, row) => (
                  <Button size="small" htmlType="button" onClick={() => void loadHouseholdDetail(row.householdId)}>
                    {S.viewDetail}
                  </Button>
                )
              }]}
              dataSource={householdView.rows}
              rowKey={(row, _idx) => row.householdId}
              pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [5, 10, 20] }}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
            {householdView.detail && (
              <>
                <Typography.Title
                  level={2}
                  style={{
                    marginTop: 0
                  }}>{t.pages.nv07.householdDetail.replace('{name}', householdView.detail.headName ?? '')}</Typography.Title>
                <Typography.Text type='secondary' style={{ display: 'block', marginBottom: 12 }}>
                  {S.viewedAtLabel}: {householdView.viewedAt}
                </Typography.Text>
                <Table
                  columns={[{
                    title: t.pages.nv07.feeType,
                    key: 'c0',
                    render: (_, item) => <>{item.feeTypeName}</>
                  }, {
                    title: t.pages.nv07.required,
                    key: 'c1',
                    render: (_, item) => <>{vnd(item.requiredVnd)}</>
                  }, {
                    title: t.pages.nv07.paidWord,
                    key: 'c2',
                    render: (_, item) => <>{vnd(item.paidVnd)}</>
                  }, {
                    title: t.pages.nv07.outstanding,
                    key: 'c3',
                    render: (_, item) => <>{vnd(item.outstandingVnd)}</>
                  }, {
                    title: t.pages.nv07.dueDate,
                    key: 'c4',
                    render: (_, item) => <>{item.dueDate ?? ''}</>
                  }, {
                    title: S.itemStatus,
                    key: 'c5',
                    render: (_, item) => <>{itemStatusLabel(item)}</>
                  }]}
                  dataSource={householdView.detail.items}
                  rowKey={(item, _idx) => item.feeTypeId}
                  pagination={false}
                  size='small'
                  scroll={{
                    x: 'max-content'
                  }}></Table>
              </>
            )}
          </>
        )}
      </Card>
            ),
          },
          {
            key: 'by-type', label: t.pages.nv07.tabByType,
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Button onClick={() => void loadTypeSummary()} htmlType='button' type='primary'>{t.pages.nv07.runTypeSummary}</Button>
        {typeView && (
          <>
            <Typography.Text type='secondary' style={{ display: 'block', marginBottom: 12 }}>
              {S.viewedAtLabel}: {typeView.viewedAt}
            </Typography.Text>
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={typeView.rows}
              rowKey={(row) => row.feeTypeId}
              columns={[
                { title: t.pages.nv07.feeType, key: 'feeTypeName', render: (_: unknown, row) => row.feeTypeName },
                { title: t.pages.nv07.required, key: 'requiredVnd', render: (_: unknown, row) => vnd(row.requiredVnd) },
                { title: t.pages.nv07.paidWord, key: 'paidVnd', render: (_: unknown, row) => vnd(row.paidVnd) },
                { title: t.pages.nv07.outstanding, key: 'outstandingVnd', render: (_: unknown, row) => vnd(row.outstandingVnd) },
                { title: t.pages.nv07.householdsWithFee, key: 'householdsWithFee', render: (_: unknown, row) => row.householdsWithFee },
                { title: t.pages.nv07.householdsPaid, key: 'householdsPaid', render: (_: unknown, row) => row.householdsPaid },
              ]}
              summary={() => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>{t.pages.nv07.totalWord}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><strong>{vnd(typeView.totalRequiredVnd)}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={2}><strong>{vnd(typeView.totalPaidVnd)}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={3}><strong>{vnd(typeView.totalOutstandingVnd)}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={4}><Typography.Text type="secondary">{S.householdsNotSummed}</Typography.Text></Table.Summary.Cell>
                    <Table.Summary.Cell index={5}><Typography.Text type="secondary">{S.householdsNotSummed}</Typography.Text></Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </>
        )}
      </Card>
            ),
          },
          {
            key: 'counts', label: S.tabCounts,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12, alignItems: 'end' }}>
                  <Field label={t.pages.nv07.countsCutoff}>
                    <AppDatePicker value={countsCutoff} onChange={(e) => setCountsCutoff(e.target.value)} />
                  </Field>
                  <Button onClick={() => void loadCounts()} htmlType="button" type="primary">{t.pages.nv07.runCounts}</Button>
                </div>
                {countsView && (
                  <>
                    <Typography.Text type="secondary" style={{ display: 'block', marginTop: 16 }}>
                      {S.viewedAtLabel}: {countsView.viewedAt} · {t.pages.nv07.cutoffWord}: {countsView.cutoffDate ?? countsCutoff}
                    </Typography.Text>
                    <Table
                      size="small"
                      pagination={false}
                      dataSource={[
                        { key: 'total', label: t.pages.nv07.totalHouseholdsWord, value: countsView.totalHouseholds },
                        { key: 'paid', label: t.pages.nv07.paidInFullWord, value: countsView.paidAll },
                        { key: 'overdue', label: t.pages.nv07.unpaidOverdueWord, value: countsView.unpaidOverdue },
                        { key: 'notyet', label: t.pages.nv07.unpaidNotYetOverdueWord, value: countsView.unpaidNotOverdue },
                      ]}
                      rowKey={(row) => row.key}
                      columns={[
                        { title: S.householdsWord, key: 'label', render: (_: unknown, row) => row.label },
                        { title: t.pages.nv07.countsCutoff ? S.tabCounts : '', key: 'value', render: (_: unknown, row) => row.value },
                      ]}
                    />
                    <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
                      {S.countsRelation}
                    </Typography.Text>
                  </>
                )}
              </Card>
            ),
          },
          {
            key: 'overdue', label: t.pages.nv07.tabOverdue,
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
          <Field label={t.pages.nv07.overdueCutoff}>
            <AppDatePicker value={overdueForm.cutoffDate} onChange={(e) => setOverdueForm({ ...overdueForm, cutoffDate: e.target.value })} />
          </Field>
          <Field label={t.pages.nv07.overdueHousehold}>
            <AppSelect value={overdueForm.householdId} onChange={(e) => setOverdueForm({ ...overdueForm, householdId: Number(e.target.value) })}>
              <option value={0}>{t.pages.nv07.allHouseholds}</option>
              {households.map((h) => <option key={h.id} value={h.id}>{householdOptionLabel(h)}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.nv07.overdueFeeType}>
            <AppSelect value={overdueForm.feeTypeId} onChange={(e) => setOverdueForm({ ...overdueForm, feeTypeId: Number(e.target.value) })}>
              <option value={0}>{t.pages.nv07.allFeeTypes}</option>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
          <Radio.Group
            value={overdueForm.overdueOnly ? 'overdue' : 'all'}
            onChange={(e) => setOverdueForm({ ...overdueForm, overdueOnly: e.target.value === 'overdue' })}
          >
            <Radio value="all">{S.overdueAllScope}</Radio>
            <Radio value="overdue">{S.overdueOnlyScope}</Radio>
          </Radio.Group>
          <Button onClick={() => void loadOverdue()} htmlType='button' type='primary'>{S.listOverdueDynamic}</Button>
        </div>
        {overdueView && (
          <>
            <Typography.Text type='secondary' style={{ display: 'block', marginBottom: 12 }}>
              {S.viewedAtLabel}: {overdueView.viewedAt} · {t.pages.nv07.cutoffWord}: {overdueView.cutoffDate ?? overdueForm.cutoffDate} · {t.pages.nv07.householdsWord}: {overdueView.householdCount} · {t.pages.nv07.totalOutstanding}: {vnd(overdueView.totalOutstandingVnd)}
            </Typography.Text>
            <Table
              columns={[{
                title: t.common.apartment,
                key: 'c0',
                render: (_, row) => <>{row.apartmentNumber}</>
              }, {
                title: t.pages.nv07.headOfHousehold,
                key: 'c1',
                render: (_, row) => <>{row.headName}</>
              }, {
                title: t.pages.nv07.outstanding,
                key: 'c2',
                render: (_, row) => <>{vnd(row.outstandingVnd)}</>
              }, {
                title: t.pages.nv07.feeItems,
                key: 'c3',
                render: (_, row) => (
                  <Table
                    size="small"
                    pagination={false}
                    dataSource={row.items}
                    rowKey={(item) => item.feeTypeId}
                    columns={[
                      { title: t.pages.nv07.feeType, key: 'feeTypeName', render: (_: unknown, item) => item.feeTypeName ?? '' },
                      { title: t.pages.nv07.required, key: 'requiredVnd', render: (_: unknown, item) => vnd(item.requiredVnd) },
                      { title: t.pages.nv07.paidWord, key: 'paidVnd', render: (_: unknown, item) => vnd(item.paidVnd) },
                      { title: t.pages.nv07.outstanding, key: 'outstandingVnd', render: (_: unknown, item) => vnd(item.outstandingVnd) },
                      { title: t.pages.nv07.dueDate, key: 'dueDate', render: (_: unknown, item) => item.dueDate ?? '' },
                    ]}
                  />
                )
              }]}
              dataSource={overdueView.households}
              rowKey={(row, _idx) => row.householdId}
              pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [5, 10, 20] }}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
          </>
        )}
      </Card>
            ),
          },
          {
            key: 'donations', label: t.pages.nv07.tabDonations,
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
          <Field label={t.pages.nv07.donationType}>
            <AppSelect value={donationFilter.donationTypeId} onChange={(e) => setDonationFilter({ ...donationFilter, donationTypeId: Number(e.target.value) })}>
              <option value={0}>{t.pages.nv07.allDonationTypes}</option>
              {donationTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
          <Field label={t.pages.nv07.campaignsFrom}>
            <AppDatePicker value={donationFilter.from} onChange={(e) => setDonationFilter({ ...donationFilter, from: e.target.value })} />
          </Field>
          <Field label={t.pages.nv07.campaignsTo}>
            <AppDatePicker value={donationFilter.to} onChange={(e) => setDonationFilter({ ...donationFilter, to: e.target.value })} />
          </Field>
          <Button onClick={() => void loadCampaignOptions()} htmlType='button' type='primary'>{t.pages.nv07.loadCampaigns}</Button>
          <Typography.Text type="secondary">{S.donationScopeHint}</Typography.Text>
        </div>
        {campaignOptions.length > 0 && (
          <Table
            columns={[{
              title: t.pages.nv07.campaignCol,
              key: 'c0',
              render: (_, option) => <>{option.campaignName}</>
            }, {
              title: t.pages.nv07.donationType,
              key: 'c1',
              render: (_, option) => <>{option.donationTypeName}</>
            }, {
              title: t.pages.nv07.startCol,
              key: 'c2',
              render: (_, option) => <>{option.startDate}</>
            }, {
              title: t.pages.nv07.endCol,
              key: 'c3',
              render: (_, option) => <>{option.endDate ?? ''}</>
            }, {
              title: t.common.status,
              key: 'c4',
              render: (_, option) => <>{campaignStatusLabel(option)}</>
            }, {
              title: t.common.actions,
              key: 'c5',

              render: (_, option) => <>
                <Button
                  onClick={() => void loadDonationStats(option.campaignId)}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  {t.pages.nv07.viewDonationStats}
                </Button>
              </>
            }]}
            dataSource={campaignOptions}
            rowKey={(option, _idx) => option.campaignId}
            pagination={false}
            size='small'
            scroll={{
              x: 'max-content'
            }}></Table>
        )}
        {donationView && (
          <>
            <Typography.Text type='secondary'>
              {donationView.donationTypeName} · {t.pages.nv07.donatedWord}: {vnd(donationView.donatedTotalVnd)}
              {donationView.targetAmount && donationView.targetAmount > 0
                ? ` ${t.pages.nv07.ofTarget.replace('{target}', vnd(donationView.targetAmount)).replace('{pct}', donationView.achievement ? formatPercent(Number.parseFloat(donationView.achievement), locale) : '—')}`
                : ` · ${S.noTargetDash}`}{' '}
              · {t.pages.nv07.donatingHouseholds}: {donationView.donatingHouseholds} · {t.pages.nv07.registeredUnpaid}:{' '}
              {donationView.registeredUnpaidHouseholds} · {t.pages.nv07.dataAsAtWord} {donationView.viewedAt}
            </Typography.Text>
            <Table
              columns={[{
                title: t.common.apartment,
                key: 'c0',
                render: (_, line) => <>{line.apartmentNumber}</>
              }, {
                title: t.pages.nv07.headOfHousehold,
                key: 'c1',
                render: (_, line) => <>{line.headName}</>
              }, {
                title: t.common.amount,
                key: 'c2',
                render: (_, line) => <>{vnd(line.amountVnd)}</>
              }, {
                title: t.pages.nv07.donationDate,
                key: 'c3',
                render: (_, line) => <>{line.donationDate}</>
              }, {
                title: t.pages.nv07.recordedAt,
                key: 'c4',
                render: (_, line) => <>{line.recordedAt ?? ''}</>
              }]}
              dataSource={donationView.lines}
              rowKey={(line, _idx) => line.donationId}
              pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [5, 10, 20] }}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
          </>
        )}
      </Card>
            ),
          },
          {
            key: 'parking', label: t.pages.nv07.tabParking,
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>{S.feeBatchAppliesNote}</Typography.Text>
        <Button onClick={() => void loadParkingStats()} htmlType='button' type='primary'>{t.pages.nv07.runParking}</Button>
        {parkingView && (
          <>
            <Typography.Text type='secondary'>
              {t.pages.nv07.totalVehiclesSending}: {parkingView.totalVehicles} · {t.pages.nv07.householdsWithVehicles}:{' '}
              {parkingView.householdsWithVehicles} · {t.pages.nv07.dataAsAtWord} {parkingView.viewedAt}
              {parkingView.message ? ` · ${parkingView.message}` : ''}
            </Typography.Text>
            <Table
              columns={[{
                title: t.pages.nv07.vehicleType,
                key: 'c0',
                render: (_, row) => <>{vehicleTypeLabel(row.type)}</>
              }, {
                title: t.pages.nv07.count,
                key: 'c1',
                render: (_, row) => <>{row.count}</>
              }]}
              dataSource={parkingView.byType}
              rowKey={(row, _idx) => row.type}
              onRow={(row) => ({
                onClick: () => { setDrillType(row.type); void loadParkingHouseholds(row.type); },
                style: { cursor: 'pointer' },
              })}
              pagination={false}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
          </>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12, alignItems: 'end', marginTop: 16 }}>
          <Field label={t.pages.nv07.drillDownType}>
            <AppSelect value={drillType} onChange={(e) => setDrillType(e.target.value)}>
              <option value="">{t.pages.nv07.allTypes}</option>
              {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vehicleTypeLabel(vt)}</option>)}
            </AppSelect>
          </Field>
          <Button onClick={() => void loadParkingHouseholds()} htmlType='button' type='primary'>{t.pages.nv07.listParkingHouseholds}</Button>
        </div>
        {parkingHouseholdsView && (
          <>
            {parkingHouseholdsView.message && <Typography.Text type='secondary'>{parkingHouseholdsView.message}</Typography.Text>}
            <Table
              columns={[{
                title: t.common.apartment,
                key: 'c0',
                render: (_, row) => <>{row.apartmentNumber}</>
              }, {
                title: t.pages.nv07.headOfHousehold,
                key: 'c1',
                render: (_, row) => <>{row.headName}</>
              }, {
                title: t.pages.nv07.motorbikes,
                key: 'c2',
                render: (_, row) => <>{row.motorbikeCount}</>
              }, {
                title: t.pages.nv07.cars,
                key: 'c3',
                render: (_, row) => <>{row.carCount}</>
              }, {
                title: t.pages.nv07.totalWord,
                key: 'c4',
                render: (_, row) => <>{row.totalCount}</>
              }]}
              dataSource={parkingHouseholdsView.households}
              rowKey={(row, _idx) => row.householdId}
              pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [5, 10, 20] }}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
          </>
        )}
      </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
