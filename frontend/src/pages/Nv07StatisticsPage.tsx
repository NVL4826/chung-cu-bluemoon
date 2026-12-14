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
import { Alert, Button, Card, Input, Typography, Table, Tabs, Checkbox } from 'antd';
const vnd = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;

/**
 * Thống kê NV07 (UC057-062) chỉ Ban quản trị: theo hộ/loại trong đợt thu, đếm hộ tại
 * ngày chốt, danh sách quá hạn, đóng góp theo đợt (đào xuống dòng có recordedAt) và
 * gửi xe (tổng quan + đào xuống theo loại xe).
 */
export default function Nv07StatisticsPage() {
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
  const [countsCutoff, setCountsCutoff] = useState('');
  const [overdueForm, setOverdueForm] = useState({
    cutoffDate: '', overdueOnly: false, householdId: 0, feeTypeId: 0,
  });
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
    await run(async () => {
      setCountsView(await nv07StatisticsService.householdCounts(
        batchId, countsCutoff.trim() ? countsCutoff.trim() : undefined,
      ));
    });
  }

  async function loadOverdue() {
    if (!batchId) return;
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

  async function loadParkingHouseholds() {
    await run(async () => {
      setParkingHouseholdsView(await nv07StatisticsService.parkingHouseholds(drillType || undefined));
    });
  }

  return (
    <div>
      <PageHeader
        title="Fee & Parking Statistics"
        extra={
          <Field label="Fee batch">
            <AppSelect value={batchId || undefined} placeholder="Select fee batch" onChange={(e) => setBatchId(Number(e.target.value))}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </AppSelect>
          </Field>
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
        defaultActiveKey="households"
        items={[
          {
            key: 'households', label: 'Households',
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
          <Field label="Household filter">
            <AppSelect value={queryForm.householdId} onChange={(e) => setQueryForm({ ...queryForm, householdId: Number(e.target.value) })}>
              <option value={0}>All households</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="Fee type filter">
            <AppSelect value={queryForm.feeTypeId} onChange={(e) => setQueryForm({ ...queryForm, feeTypeId: Number(e.target.value) })}>
              <option value={0}>All fee types</option>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
          <Field label="Status filter">
            <AppSelect value={queryForm.status} onChange={(e) => setQueryForm({ ...queryForm, status: e.target.value })}>
              <option value="">All statuses</option>
              <option value="PAID">Paid in full</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="NOT_PAID">Nothing paid</option>
            </AppSelect>
          </Field>
          <Field label="Apartment number filter">
            <Input value={queryForm.apartmentNumber} onChange={(e) => setQueryForm({ ...queryForm, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Head name filter">
            <Input value={queryForm.headName} onChange={(e) => setQueryForm({ ...queryForm, headName: e.target.value })} />
          </Field>
          <Button onClick={() => void loadHouseholdQuery()} htmlType='button' type='primary'>Query households</Button>
        </div>
        {householdView && (
          <>
            <Typography.Text type='secondary'>
              Batch totals — Required: {vnd(householdView.batchRequiredVnd)} · Paid: {vnd(householdView.batchPaidVnd)}{' '}
              · Outstanding: {vnd(householdView.batchOutstandingVnd)} · Data as at {householdView.viewedAt}
            </Typography.Text>
            <Typography.Text type='secondary'>
              Listed households — Required: {vnd(householdView.listedRequiredVnd)} · Paid: {vnd(householdView.listedPaidVnd)}{' '}
              · Outstanding: {vnd(householdView.listedOutstandingVnd)}
            </Typography.Text>
            <Table
              columns={[{
                title: 'Apartment',
                key: 'c0',
                render: (_, row) => <>{row.apartmentNumber}</>
              }, {
                title: 'Head of household',
                key: 'c1',
                render: (_, row) => <>{row.headName}</>
              }, {
                title: 'Required',
                key: 'c2',
                render: (_, row) => <>{vnd(row.requiredVnd)}</>
              }, {
                title: 'Paid',
                key: 'c3',
                render: (_, row) => <>{vnd(row.paidVnd)}</>
              }, {
                title: 'Outstanding',
                key: 'c4',
                render: (_, row) => <>{vnd(row.outstandingVnd)}</>
              }, {
                title: 'Status',
                key: 'c5',
                render: (_, row) => <>{row.status}</>
              }]}
              dataSource={householdView.rows}
              rowKey={(row, _idx) => row.householdId}
              pagination={false}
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
                  }}>Household detail — {householdView.detail.headName}</Typography.Title>
                <Table
                  columns={[{
                    title: 'Fee type',
                    key: 'c0',
                    render: (_, item) => <>{item.feeTypeName}</>
                  }, {
                    title: 'Required',
                    key: 'c1',
                    render: (_, item) => <>{vnd(item.requiredVnd)}</>
                  }, {
                    title: 'Paid',
                    key: 'c2',
                    render: (_, item) => <>{vnd(item.paidVnd)}</>
                  }, {
                    title: 'Outstanding',
                    key: 'c3',
                    render: (_, item) => <>{vnd(item.outstandingVnd)}</>
                  }, {
                    title: 'Due date',
                    key: 'c4',
                    render: (_, item) => <>{item.dueDate ?? ''}</>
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
            key: 'by-type', label: 'By fee type',
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Button onClick={() => void loadTypeSummary()} htmlType='button' type='primary'>Run type summary</Button>
        {typeView && (
          <>
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={typeView.rows}
              rowKey={(row) => row.feeTypeId}
              columns={[
                { title: 'Fee type', key: 'feeTypeName', render: (_: unknown, row) => row.feeTypeName },
                { title: 'Required', key: 'requiredVnd', render: (_: unknown, row) => vnd(row.requiredVnd) },
                { title: 'Paid', key: 'paidVnd', render: (_: unknown, row) => vnd(row.paidVnd) },
                { title: 'Outstanding', key: 'outstandingVnd', render: (_: unknown, row) => vnd(row.outstandingVnd) },
                { title: 'Households with fee', key: 'householdsWithFee', render: (_: unknown, row) => row.householdsWithFee },
                { title: 'Households paid', key: 'householdsPaid', render: (_: unknown, row) => row.householdsPaid },
              ]}
              summary={() => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>Total</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><strong>{vnd(typeView.totalRequiredVnd)}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={2}><strong>{vnd(typeView.totalPaidVnd)}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={3}><strong>{vnd(typeView.totalOutstandingVnd)}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={4} />
                    <Table.Summary.Cell index={5} />
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12, alignItems: 'end', marginTop: 16 }}>
          <Field label="Counts cutoff date">
            <AppDatePicker value={countsCutoff} onChange={(e) => setCountsCutoff(e.target.value)} />
          </Field>
          <Button onClick={() => void loadCounts()} htmlType='button' type='primary'>Run household counts</Button>
        </div>
        {countsView && (
          <Typography.Text type='secondary'>
            Total households: {countsView.totalHouseholds} · Paid in full: {countsView.paidAll} · Unpaid:{' '}
            {countsView.unpaidAll} · Unpaid overdue: {countsView.unpaidOverdue} · Unpaid not yet overdue:{' '}
            {countsView.unpaidNotOverdue}
            {countsView.cutoffDate ? ` · Cutoff ${countsView.cutoffDate}` : ''}
          </Typography.Text>
        )}
      </Card>
            ),
          },
          {
            key: 'overdue', label: 'Overdue',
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
          <Field label="Overdue cutoff date">
            <AppDatePicker value={overdueForm.cutoffDate} onChange={(e) => setOverdueForm({ ...overdueForm, cutoffDate: e.target.value })} />
          </Field>
          <Field label="Overdue household">
            <AppSelect value={overdueForm.householdId} onChange={(e) => setOverdueForm({ ...overdueForm, householdId: Number(e.target.value) })}>
              <option value={0}>All households</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </AppSelect>
          </Field>
          <Field label="Overdue fee type">
            <AppSelect value={overdueForm.feeTypeId} onChange={(e) => setOverdueForm({ ...overdueForm, feeTypeId: Number(e.target.value) })}>
              <option value={0}>All fee types</option>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
          <Checkbox
            checked={overdueForm.overdueOnly}
            onChange={(e) => setOverdueForm({ ...overdueForm, overdueOnly: e.target.checked })}
          >
            Overdue only
          </Checkbox>
          <Button onClick={() => void loadOverdue()} htmlType='button' type='primary'>List overdue households</Button>
        </div>
        {overdueView && (
          <>
            <Typography.Text type='secondary'>
              Households: {overdueView.householdCount} · Total outstanding: {vnd(overdueView.totalOutstandingVnd)}
              {overdueView.cutoffDate ? ` · Cutoff ${overdueView.cutoffDate}` : ''}
            </Typography.Text>
            <Table
              columns={[{
                title: 'Apartment',
                key: 'c0',
                render: (_, row) => <>{row.apartmentNumber}</>
              }, {
                title: 'Head of household',
                key: 'c1',
                render: (_, row) => <>{row.headName}</>
              }, {
                title: 'Outstanding',
                key: 'c2',
                render: (_, row) => <>{vnd(row.outstandingVnd)}</>
              }, {
                title: 'Fee items',
                key: 'c3',
                render: (_, row) => <>{row.items.map((item) => `${item.feeTypeName}: ${vnd(item.outstandingVnd)}`).join('; ')}</>
              }]}
              dataSource={overdueView.households}
              rowKey={(row, _idx) => row.householdId}
              pagination={false}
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
            key: 'donations', label: 'Donations',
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
          <Field label="Donation type">
            <AppSelect value={donationFilter.donationTypeId} onChange={(e) => setDonationFilter({ ...donationFilter, donationTypeId: Number(e.target.value) })}>
              <option value={0}>All donation types</option>
              {donationTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </AppSelect>
          </Field>
          <Field label="Campaigns from">
            <AppDatePicker value={donationFilter.from} onChange={(e) => setDonationFilter({ ...donationFilter, from: e.target.value })} />
          </Field>
          <Field label="Campaigns to">
            <AppDatePicker value={donationFilter.to} onChange={(e) => setDonationFilter({ ...donationFilter, to: e.target.value })} />
          </Field>
          <Button onClick={() => void loadCampaignOptions()} htmlType='button' type='primary'>Load donation campaigns</Button>
        </div>
        {campaignOptions.length > 0 && (
          <Table
            columns={[{
              title: 'Campaign',
              key: 'c0',
              render: (_, option) => <>{option.campaignName}</>
            }, {
              title: 'Donation type',
              key: 'c1',
              render: (_, option) => <>{option.donationTypeName}</>
            }, {
              title: 'Start',
              key: 'c2',
              render: (_, option) => <>{option.startDate}</>
            }, {
              title: 'End',
              key: 'c3',
              render: (_, option) => <>{option.endDate ?? ''}</>
            }, {
              title: 'Status',
              key: 'c4',
              render: (_, option) => <>{option.closedByTime ? 'Closed (time ended)' : option.displayStatus}</>
            }, {
              title: 'Actions',
              key: 'c5',

              render: (_, option) => <>
                <Button
                  onClick={() => void loadDonationStats(option.campaignId)}
                  htmlType='button'
                  size='small'
                  type='primary'>
                  View donation statistics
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
              {donationView.donationTypeName} · Donated: {vnd(donationView.donatedTotalVnd)}
              {donationView.targetAmount ? ` of target ${vnd(donationView.targetAmount)} (${donationView.achievement ?? ''})` : ''}{' '}
              · Donating households: {donationView.donatingHouseholds} · Registered unpaid:{' '}
              {donationView.registeredUnpaidHouseholds} · Data as at {donationView.viewedAt}
            </Typography.Text>
            <Table
              columns={[{
                title: 'Apartment',
                key: 'c0',
                render: (_, line) => <>{line.apartmentNumber}</>
              }, {
                title: 'Head of household',
                key: 'c1',
                render: (_, line) => <>{line.headName}</>
              }, {
                title: 'Amount',
                key: 'c2',
                render: (_, line) => <>{vnd(line.amountVnd)}</>
              }, {
                title: 'Donation date',
                key: 'c3',
                render: (_, line) => <>{line.donationDate}</>
              }, {
                title: 'Recorded at',
                key: 'c4',
                render: (_, line) => <>{line.recordedAt ?? ''}</>
              }]}
              dataSource={donationView.lines}
              rowKey={(line, _idx) => line.donationId}
              pagination={false}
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
            key: 'parking', label: 'Parking',
            children: (
      <Card style={{
        marginBottom: 18
      }}>
        <Button onClick={() => void loadParkingStats()} htmlType='button' type='primary'>Run parking statistics</Button>
        {parkingView && (
          <>
            <Typography.Text type='secondary'>
              Total vehicles sending: {parkingView.totalVehicles} · Households with vehicles:{' '}
              {parkingView.householdsWithVehicles} · Data as at {parkingView.viewedAt}
              {parkingView.message ? ` · ${parkingView.message}` : ''}
            </Typography.Text>
            <Table
              columns={[{
                title: 'Vehicle type',
                key: 'c0',
                render: (_, row) => <>{row.type}</>
              }, {
                title: 'Count',
                key: 'c1',
                render: (_, row) => <>{row.count}</>
              }]}
              dataSource={parkingView.byType}
              rowKey={(row, _idx) => row.type}
              pagination={false}
              size='small'
              scroll={{
                x: 'max-content'
              }}></Table>
          </>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12, alignItems: 'end', marginTop: 16 }}>
          <Field label="Drill-down vehicle type">
            <AppSelect value={drillType} onChange={(e) => setDrillType(e.target.value)}>
              <option value="">All types</option>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </AppSelect>
          </Field>
          <Button onClick={() => void loadParkingHouseholds()} htmlType='button' type='primary'>List parking households</Button>
        </div>
        {parkingHouseholdsView && (
          <>
            {parkingHouseholdsView.message && <Typography.Text type='secondary'>{parkingHouseholdsView.message}</Typography.Text>}
            <Table
              columns={[{
                title: 'Apartment',
                key: 'c0',
                render: (_, row) => <>{row.apartmentNumber}</>
              }, {
                title: 'Head of household',
                key: 'c1',
                render: (_, row) => <>{row.headName}</>
              }, {
                title: 'Motorbikes',
                key: 'c2',
                render: (_, row) => <>{row.motorbikeCount}</>
              }, {
                title: 'Cars',
                key: 'c3',
                render: (_, row) => <>{row.carCount}</>
              }, {
                title: 'Total',
                key: 'c4',
                render: (_, row) => <>{row.totalCount}</>
              }]}
              dataSource={parkingHouseholdsView.households}
              rowKey={(row, _idx) => row.householdId}
              pagination={false}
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
