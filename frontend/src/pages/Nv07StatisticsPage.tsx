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
import Field from '../components/Field';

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
      <h1 className="page-title">Fee & Parking Statistics</h1>
      {error && <div className="error-box">{error}</div>}

      <div className="panel">
        <h2>Fee batch</h2>
        <div className="form-grid">
          <Field label="Fee batch">
            <select value={batchId} onChange={(e) => setBatchId(Number(e.target.value))}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Household filter">
            <select value={queryForm.householdId} onChange={(e) => setQueryForm({ ...queryForm, householdId: Number(e.target.value) })}>
              <option value={0}>All households</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="Fee type filter">
            <select value={queryForm.feeTypeId} onChange={(e) => setQueryForm({ ...queryForm, feeTypeId: Number(e.target.value) })}>
              <option value={0}>All fee types</option>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Status filter">
            <select value={queryForm.status} onChange={(e) => setQueryForm({ ...queryForm, status: e.target.value })}>
              <option value="">All statuses</option>
              <option value="PAID">Paid in full</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="NOT_PAID">Nothing paid</option>
            </select>
          </Field>
          <Field label="Apartment number filter">
            <input value={queryForm.apartmentNumber} onChange={(e) => setQueryForm({ ...queryForm, apartmentNumber: e.target.value })} />
          </Field>
          <Field label="Head name filter">
            <input value={queryForm.headName} onChange={(e) => setQueryForm({ ...queryForm, headName: e.target.value })} />
          </Field>
          <button className="btn" type="button" onClick={() => void loadHouseholdQuery()}>Query households</button>
        </div>
        {householdView && (
          <>
            <p className="empty">
              Batch totals — Required: {vnd(householdView.batchRequiredVnd)} · Paid: {vnd(householdView.batchPaidVnd)}{' '}
              · Outstanding: {vnd(householdView.batchOutstandingVnd)} · Data as at {householdView.viewedAt}
            </p>
            <p className="empty">
              Listed households — Required: {vnd(householdView.listedRequiredVnd)} · Paid: {vnd(householdView.listedPaidVnd)}{' '}
              · Outstanding: {vnd(householdView.listedOutstandingVnd)}
            </p>
            <table className="table">
              <thead>
                <tr><th>Apartment</th><th>Head of household</th><th>Required</th><th>Paid</th><th>Outstanding</th><th>Status</th></tr>
              </thead>
              <tbody>
                {householdView.rows.map((row) => (
                  <tr key={row.householdId}>
                    <td>{row.apartmentNumber}</td><td>{row.headName}</td>
                    <td>{vnd(row.requiredVnd)}</td><td>{vnd(row.paidVnd)}</td>
                    <td>{vnd(row.outstandingVnd)}</td><td>{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {householdView.detail && (
              <>
                <h2>Household detail — {householdView.detail.headName}</h2>
                <table className="table">
                  <thead>
                    <tr><th>Fee type</th><th>Required</th><th>Paid</th><th>Outstanding</th><th>Due date</th></tr>
                  </thead>
                  <tbody>
                    {householdView.detail.items.map((item) => (
                      <tr key={item.feeTypeId}>
                        <td>{item.feeTypeName}</td><td>{vnd(item.requiredVnd)}</td>
                        <td>{vnd(item.paidVnd)}</td><td>{vnd(item.outstandingVnd)}</td>
                        <td>{item.dueDate ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}
      </div>

      <div className="panel">
        <h2>Totals by fee type</h2>
        <button className="btn" type="button" onClick={() => void loadTypeSummary()}>Run type summary</button>
        {typeView && (
          <>
            <table className="table">
              <thead>
                <tr><th>Fee type</th><th>Required</th><th>Paid</th><th>Outstanding</th><th>Households with fee</th><th>Households paid</th></tr>
              </thead>
              <tbody>
                {typeView.rows.map((row) => (
                  <tr key={row.feeTypeId}>
                    <td>{row.feeTypeName}</td><td>{vnd(row.requiredVnd)}</td><td>{vnd(row.paidVnd)}</td>
                    <td>{vnd(row.outstandingVnd)}</td><td>{row.householdsWithFee}</td><td>{row.householdsPaid}</td>
                  </tr>
                ))}
                <tr>
                  <td><strong>Total</strong></td>
                  <td><strong>{vnd(typeView.totalRequiredVnd)}</strong></td>
                  <td><strong>{vnd(typeView.totalPaidVnd)}</strong></td>
                  <td><strong>{vnd(typeView.totalOutstandingVnd)}</strong></td><td /><td />
                </tr>
              </tbody>
            </table>
          </>
        )}
        <div className="form-grid" style={{ marginTop: 16 }}>
          <Field label="Counts cutoff date">
            <input type="date" value={countsCutoff} onChange={(e) => setCountsCutoff(e.target.value)} />
          </Field>
          <button className="btn" type="button" onClick={() => void loadCounts()}>Run household counts</button>
        </div>
        {countsView && (
          <p className="empty">
            Total households: {countsView.totalHouseholds} · Paid in full: {countsView.paidAll} · Unpaid:{' '}
            {countsView.unpaidAll} · Unpaid overdue: {countsView.unpaidOverdue} · Unpaid not yet overdue:{' '}
            {countsView.unpaidNotOverdue}
            {countsView.cutoffDate ? ` · Cutoff ${countsView.cutoffDate}` : ''}
          </p>
        )}
      </div>

      <div className="panel">
        <h2>Overdue households</h2>
        <div className="form-grid">
          <Field label="Overdue cutoff date">
            <input type="date" value={overdueForm.cutoffDate} onChange={(e) => setOverdueForm({ ...overdueForm, cutoffDate: e.target.value })} />
          </Field>
          <Field label="Overdue household">
            <select value={overdueForm.householdId} onChange={(e) => setOverdueForm({ ...overdueForm, householdId: Number(e.target.value) })}>
              <option value={0}>All households</option>
              {households.map((h) => <option key={h.id} value={h.id}>{h.householdCode}</option>)}
            </select>
          </Field>
          <Field label="Overdue fee type">
            <select value={overdueForm.feeTypeId} onChange={(e) => setOverdueForm({ ...overdueForm, feeTypeId: Number(e.target.value) })}>
              <option value={0}>All fee types</option>
              {feeTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <label className="field">
            <input
              type="checkbox" checked={overdueForm.overdueOnly}
              onChange={(e) => setOverdueForm({ ...overdueForm, overdueOnly: e.target.checked })}
            />{' '}
            Overdue only
          </label>
          <button className="btn" type="button" onClick={() => void loadOverdue()}>List overdue households</button>
        </div>
        {overdueView && (
          <>
            <p className="empty">
              Households: {overdueView.householdCount} · Total outstanding: {vnd(overdueView.totalOutstandingVnd)}
              {overdueView.cutoffDate ? ` · Cutoff ${overdueView.cutoffDate}` : ''}
            </p>
            <table className="table">
              <thead>
                <tr><th>Apartment</th><th>Head of household</th><th>Outstanding</th><th>Fee items</th></tr>
              </thead>
              <tbody>
                {overdueView.households.map((row) => (
                  <tr key={row.householdId}>
                    <td>{row.apartmentNumber}</td><td>{row.headName}</td><td>{vnd(row.outstandingVnd)}</td>
                    <td>{row.items.map((item) => `${item.feeTypeName}: ${vnd(item.outstandingVnd)}`).join('; ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Donation statistics</h2>
        <div className="form-grid">
          <Field label="Donation type">
            <select value={donationFilter.donationTypeId} onChange={(e) => setDonationFilter({ ...donationFilter, donationTypeId: Number(e.target.value) })}>
              <option value={0}>All donation types</option>
              {donationTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Campaigns from">
            <input type="date" value={donationFilter.from} onChange={(e) => setDonationFilter({ ...donationFilter, from: e.target.value })} />
          </Field>
          <Field label="Campaigns to">
            <input type="date" value={donationFilter.to} onChange={(e) => setDonationFilter({ ...donationFilter, to: e.target.value })} />
          </Field>
          <button className="btn" type="button" onClick={() => void loadCampaignOptions()}>Load donation campaigns</button>
        </div>
        {campaignOptions.length > 0 && (
          <table className="table">
            <thead>
              <tr><th>Campaign</th><th>Donation type</th><th>Start</th><th>End</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {campaignOptions.map((option) => (
                <tr key={option.campaignId}>
                  <td>{option.campaignName}</td><td>{option.donationTypeName}</td>
                  <td>{option.startDate}</td><td>{option.endDate ?? ''}</td>
                  <td>{option.closedByTime ? 'Closed (time ended)' : option.displayStatus}</td>
                  <td>
                    <button
                      type="button" className="btn small"
                      onClick={() => void loadDonationStats(option.campaignId)}
                    >
                      View donation statistics
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {donationView && (
          <>
            <p className="empty">
              {donationView.donationTypeName} · Donated: {vnd(donationView.donatedTotalVnd)}
              {donationView.targetAmount ? ` of target ${vnd(donationView.targetAmount)} (${donationView.achievement ?? ''})` : ''}{' '}
              · Donating households: {donationView.donatingHouseholds} · Registered unpaid:{' '}
              {donationView.registeredUnpaidHouseholds} · Data as at {donationView.viewedAt}
            </p>
            <table className="table">
              <thead>
                <tr><th>Apartment</th><th>Head of household</th><th>Amount</th><th>Donation date</th><th>Recorded at</th></tr>
              </thead>
              <tbody>
                {donationView.lines.map((line) => (
                  <tr key={line.donationId}>
                    <td>{line.apartmentNumber}</td><td>{line.headName}</td>
                    <td>{vnd(line.amountVnd)}</td><td>{line.donationDate}</td>
                    <td>{line.recordedAt ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Parking statistics</h2>
        <button className="btn" type="button" onClick={() => void loadParkingStats()}>Run parking statistics</button>
        {parkingView && (
          <>
            <p className="empty">
              Total vehicles sending: {parkingView.totalVehicles} · Households with vehicles:{' '}
              {parkingView.householdsWithVehicles} · Data as at {parkingView.viewedAt}
              {parkingView.message ? ` · ${parkingView.message}` : ''}
            </p>
            <table className="table">
              <thead><tr><th>Vehicle type</th><th>Count</th></tr></thead>
              <tbody>
                {parkingView.byType.map((row) => (
                  <tr key={row.type}><td>{row.type}</td><td>{row.count}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <div className="form-grid" style={{ marginTop: 16 }}>
          <Field label="Drill-down vehicle type">
            <select value={drillType} onChange={(e) => setDrillType(e.target.value)}>
              <option value="">All types</option>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void loadParkingHouseholds()}>List parking households</button>
        </div>
        {parkingHouseholdsView && (
          <>
            {parkingHouseholdsView.message && <p className="empty">{parkingHouseholdsView.message}</p>}
            <table className="table">
              <thead>
                <tr><th>Apartment</th><th>Head of household</th><th>Motorbikes</th><th>Cars</th><th>Total</th></tr>
              </thead>
              <tbody>
                {parkingHouseholdsView.households.map((row) => (
                  <tr key={row.householdId}>
                    <td>{row.apartmentNumber}</td><td>{row.headName}</td>
                    <td>{row.motorbikeCount}</td><td>{row.carCount}</td><td>{row.totalCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
