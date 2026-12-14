import { useCallback, useEffect, useState } from 'react';
import { nv01StatisticsService } from '../services/nv01Statistics.service';
import { errorMessage } from '../services/api';
import type {
  ApartmentStatsCriterion,
  ApartmentStatsView,
  ResidentStatsCriterion,
  ResidentStatsScope,
  ResidentStatsView,
} from '../types/domain';
import Field from '../components/Field';

export function residentValueLabel(criterion: ResidentStatsCriterion, value: string): string {
  if (criterion === 'AGE') {
    switch (value) {
      case 'AGE_0_5':
        return '0–5 years';
      case 'AGE_6_17':
        return '6–17 years';
      case 'AGE_18_59':
        return '18–59 years';
      default:
        return '60 years and over';
    }
  }
  if (criterion === 'GENDER') {
    switch (value) {
      case 'MALE':
        return 'Male';
      case 'FEMALE':
        return 'Female';
      default:
        return 'Other';
    }
  }
  switch (value) {
    case 'PERMANENT':
      return 'Permanent residence';
    case 'TEMPORARY_RESIDENCE':
      return 'Temporary residence';
    case 'TEMPORARY_ABSENCE':
      return 'Temporary absence';
    case 'MOVED_OUT':
      return 'Moved out';
    default:
      return 'Deceased';
  }
}

export function apartmentValueLabel(criterion: ApartmentStatsCriterion, value: string): string {
  if (criterion === 'STATUS') {
    return value === 'OCCUPIED' ? 'Occupied' : 'Empty';
  }
  if (criterion === 'AREA') {
    switch (value) {
      case 'UNDER_50':
        return 'Under 50 m²';
      case 'FROM_50_TO_UNDER_100':
        return '50 to under 100 m²';
      case 'FROM_100_TO_UNDER_150':
        return '100 to under 150 m²';
      default:
        return '150 m² and over';
    }
  }
  if (value === 'UNKNOWN') {
    return criterion === 'FLOOR' ? 'No floor recorded' : 'No type recorded';
  }
  return criterion === 'FLOOR' ? `Floor ${value}` : value;
}

function percent(value: number | null): string {
  return value === null ? '' : `${value.toFixed(1)}%`;
}

export default function Nv01StatisticsPage() {
  const [residentCriterion, setResidentCriterion] = useState<ResidentStatsCriterion>('AGE');
  const [residentScope, setResidentScope] = useState<ResidentStatsScope>('RESIDING');
  const [residentView, setResidentView] = useState<ResidentStatsView | null>(null);
  const [residentError, setResidentError] = useState<string | null>(null);

  const [apartmentCriterion, setApartmentCriterion] = useState<ApartmentStatsCriterion>('STATUS');
  const [apartmentView, setApartmentView] = useState<ApartmentStatsView | null>(null);
  const [apartmentError, setApartmentError] = useState<string | null>(null);

  const loadResidents = useCallback(async () => {
    setResidentError(null);
    try {
      // Độ tuổi chỉ áp dụng cho phạm vi đang cư trú (UC004 bước 3/4a).
      const criterion = residentScope === 'RESIDING' ? residentCriterion : residentCriterion === 'AGE' ? 'GENDER' : residentCriterion;
      setResidentView(await nv01StatisticsService.residents(criterion, residentScope));
    } catch (err) {
      setResidentView(null); // lỗi lần thống kê lại: xoá bảng cũ (luồng 5a)
      setResidentError(errorMessage(err));
    }
  }, [residentCriterion, residentScope]);

  const loadApartments = useCallback(async () => {
    setApartmentError(null);
    try {
      setApartmentView(await nv01StatisticsService.apartments(apartmentCriterion));
    } catch (err) {
      setApartmentView(null); // lỗi lần thống kê lại: xoá bảng cũ (luồng 4a)
      setApartmentError(errorMessage(err));
    }
  }, [apartmentCriterion]);

  useEffect(() => {
    void loadResidents();
  }, [loadResidents]);

  useEffect(() => {
    void loadApartments();
  }, [loadApartments]);

  return (
    <div>
      <h1 className="page-title">NV01 Statistics</h1>

      <div className="panel">
        <h2>Population by characteristic</h2>
        <div className="form-grid">
          <Field label="Criterion">
            <select
              value={residentCriterion}
              onChange={(e) => setResidentCriterion(e.target.value as ResidentStatsCriterion)}
            >
              <option value="AGE" disabled={residentScope !== 'RESIDING'}>
                Age{residentScope !== 'RESIDING' ? ' (residing scope only)' : ''}
              </option>
              <option value="GENDER">Gender</option>
              <option value="RESIDENCY_STATUS">Residency status</option>
            </select>
          </Field>
          <Field label="Scope">
            <select
              value={residentScope}
              onChange={(e) => {
                const scope = e.target.value as ResidentStatsScope;
                setResidentScope(scope);
                if (scope !== 'RESIDING' && residentCriterion === 'AGE') {
                  setResidentCriterion('GENDER');
                }
              }}
            >
              <option value="RESIDING">Currently residing</option>
              <option value="ENDED">Residency ended</option>
              <option value="ALL">All</option>
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void loadResidents()}>Run statistics</button>
        </div>
        {residentError && <div className="error-box">{residentError}</div>}
        {residentView && (
          <>
            <p className="empty">
              Criterion: {residentView.criterion} · Scope: {residentView.scope} · Data as at {residentView.viewedAt}
            </p>
            {residentView.total === 0 && <p className="empty">No data in the selected scope.</p>}
            <table className="table">
              <thead>
                <tr>
                  <th>Value</th>
                  <th>Residents</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {residentView.rows.map((row) => (
                  <tr key={row.value}>
                    <td>{residentValueLabel(residentView.criterion, row.value)}</td>
                    <td>{row.count}</td>
                    <td>{percent(row.percentage)}</td>
                  </tr>
                ))}
                <tr>
                  <td><strong>Total</strong></td>
                  <td><strong>{residentView.total}</strong></td>
                  <td>{residentView.total === 0 ? '' : '100.0%'}</td>
                </tr>
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Apartments by characteristic</h2>
        <div className="form-grid">
          <Field label="Criterion">
            <select
              value={apartmentCriterion}
              onChange={(e) => setApartmentCriterion(e.target.value as ApartmentStatsCriterion)}
            >
              <option value="STATUS">Status (empty/occupied)</option>
              <option value="FLOOR">Floor</option>
              <option value="TYPE">Apartment type</option>
              <option value="AREA">Area</option>
            </select>
          </Field>
          <button className="btn" type="button" onClick={() => void loadApartments()}>Run statistics</button>
        </div>
        {apartmentError && <div className="error-box">{apartmentError}</div>}
        {apartmentView && apartmentView.empty && (
          <p className="empty">No apartment data yet. Add apartments first (UC012).</p>
        )}
        {apartmentView && !apartmentView.empty && (
          <>
            <p className="empty">
              Criterion: {apartmentView.criterion} · Data as at {apartmentView.viewedAt}
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Value</th>
                  <th>Apartments</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {apartmentView.rows.map((row) => (
                  <tr key={row.value}>
                    <td>{apartmentValueLabel(apartmentView.criterion, row.value)}</td>
                    <td>{row.count}</td>
                    <td>{percent(row.percentage)}</td>
                  </tr>
                ))}
                <tr>
                  <td><strong>Total</strong></td>
                  <td><strong>{apartmentView.total}</strong></td>
                  <td>100.0%</td>
                </tr>
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
