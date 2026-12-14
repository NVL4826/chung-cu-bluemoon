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

import AppSelect from '../components/AppSelect';
import Field from '../components/Field';
import { Alert, Button, Card, Table, Typography } from 'antd';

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
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Population Statistics</Typography.Title>

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Population by characteristic</Typography.Title>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Criterion">
            <AppSelect
              value={residentCriterion}
              onChange={(e) => setResidentCriterion(e.target.value as ResidentStatsCriterion)}
            >
              <option value="AGE" disabled={residentScope !== 'RESIDING'}>
                Age{residentScope !== 'RESIDING' ? ' (residing scope only)' : ''}
              </option>
              <option value="GENDER">Gender</option>
              <option value="RESIDENCY_STATUS">Residency status</option>
            </AppSelect>
          </Field>
          <Field label="Scope">
            <AppSelect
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
            </AppSelect>
          </Field>
          <Button onClick={() => void loadResidents()} htmlType='button' type='primary'>Run statistics</Button>
        </div>
        {residentError && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          message={residentError}></Alert>}
        {residentView && (
          <>
            <Typography.Text type='secondary'>
              Criterion: {residentView.criterion} · Scope: {residentView.scope} · Data as at {residentView.viewedAt}
            </Typography.Text>
            {residentView.total === 0 && <Typography.Text type='secondary'>No data in the selected scope.</Typography.Text>}
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={residentView.rows}
              rowKey={(row) => row.value}
              columns={[
                { title: 'Value', key: 'value', render: (_: unknown, row) => residentValueLabel(residentView.criterion, row.value) },
                { title: 'Residents', key: 'count', render: (_: unknown, row) => row.count },
                { title: 'Share', key: 'share', render: (_: unknown, row) => percent(row.percentage) },
              ]}
              summary={() => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>Total</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><strong>{residentView.total}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={2}>{residentView.total === 0 ? '' : '100.0%'}</Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </>
        )}
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Apartments by characteristic</Typography.Title>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Criterion">
            <AppSelect
              value={apartmentCriterion}
              onChange={(e) => setApartmentCriterion(e.target.value as ApartmentStatsCriterion)}
            >
              <option value="STATUS">Status (empty/occupied)</option>
              <option value="FLOOR">Floor</option>
              <option value="TYPE">Apartment type</option>
              <option value="AREA">Area</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadApartments()} htmlType='button' type='primary'>Run statistics</Button>
        </div>
        {apartmentError && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          message={apartmentError}></Alert>}
        {apartmentView && apartmentView.empty && (
          <Typography.Text type='secondary'>No apartment data yet. Add apartments first.</Typography.Text>
        )}
        {apartmentView && !apartmentView.empty && (
          <>
            <Typography.Text type='secondary'>
              Criterion: {apartmentView.criterion} · Data as at {apartmentView.viewedAt}
            </Typography.Text>
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={apartmentView.rows}
              rowKey={(row) => row.value}
              columns={[
                { title: 'Value', key: 'value', render: (_: unknown, row) => apartmentValueLabel(apartmentView.criterion, row.value) },
                { title: 'Apartments', key: 'count', render: (_: unknown, row) => row.count },
                { title: 'Share', key: 'share', render: (_: unknown, row) => percent(row.percentage) },
              ]}
              summary={() => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>Total</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><strong>{apartmentView.total}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={2}>100.0%</Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </>
        )}
      </Card>
    </div>
  );
}
