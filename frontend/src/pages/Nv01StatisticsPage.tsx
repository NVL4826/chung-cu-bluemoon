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
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Table, Tabs, Typography } from 'antd';

export function residentValueLabel(criterion: ResidentStatsCriterion, value: string, lb: Record<string, string>): string {
  if (criterion === 'AGE') {
    switch (value) {
      case 'AGE_0_5':
        return lb.age0_5;
      case 'AGE_6_17':
        return lb.age6_17;
      case 'AGE_18_59':
        return lb.age18_59;
      default:
        return lb.age60Plus;
    }
  }
  if (criterion === 'GENDER') {
    switch (value) {
      case 'MALE':
        return lb.genderMale;
      case 'FEMALE':
        return lb.genderFemale;
      default:
        return lb.genderOther;
    }
  }
  switch (value) {
    case 'PERMANENT':
      return lb.resPermanent;
    case 'TEMPORARY_RESIDENCE':
      return lb.resTemporary;
    case 'TEMPORARY_ABSENCE':
      return lb.resAbsence;
    case 'MOVED_OUT':
      return lb.resMovedOut;
    default:
      return lb.resDeceased;
  }
}

export function apartmentValueLabel(criterion: ApartmentStatsCriterion, value: string, lb: Record<string, string>): string {
  if (criterion === 'STATUS') {
    return value === 'OCCUPIED' ? lb.aptOccupied : lb.aptEmpty;
  }
  if (criterion === 'AREA') {
    switch (value) {
      case 'UNDER_50':
        return lb.areaUnder50;
      case 'FROM_50_TO_UNDER_100':
        return lb.area50_100;
      case 'FROM_100_TO_UNDER_150':
        return lb.area100_150;
      default:
        return lb.area150Plus;
    }
  }
  if (value === 'UNKNOWN') {
    return criterion === 'FLOOR' ? lb.noFloor : lb.noType;
  }
  return criterion === 'FLOOR' ? lb.floorValue.replace('{value}', value) : value;
}

function percent(value: number | null): string {
  return value === null ? '' : `${value.toFixed(1)}%`;
}

export default function Nv01StatisticsPage() {
  const { t } = useLocale();
  const S = t.pages.nv01;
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
      <PageHeader title={t.menu.populationStatistics} />

      <Tabs
        defaultActiveKey="residents"
        items={[
          {
            key: 'residents', label: t.menu.residents,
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
          <Field label={S.criterion}>
            <AppSelect
              value={residentCriterion}
              onChange={(e) => setResidentCriterion(e.target.value as ResidentStatsCriterion)}
            >
              <option value="AGE" disabled={residentScope !== 'RESIDING'}>
                {residentScope !== 'RESIDING' ? S.ageResidingOnly : S.age}
              </option>
              <option value="GENDER">{S.gender}</option>
              <option value="RESIDENCY_STATUS">{S.residencyStatus}</option>
            </AppSelect>
          </Field>
          <Field label={S.scope}>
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
              <option value="RESIDING">{S.currentlyResiding}</option>
              <option value="ENDED">{S.scopeEnded}</option>
              <option value="ALL">{t.common.all}</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadResidents()} htmlType='button' type='primary'>{S.runStatistics}</Button>
        </div>
        {residentError && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={residentError}></Alert>}
        {residentView && (
          <>
            <Typography.Text type='secondary'>
              {S.criterionScopeLine.replace('{criterion}', residentView.criterion).replace('{scope}', residentView.scope).replace('{when}', residentView.viewedAt)}
            </Typography.Text>
            {residentView.total === 0 && <Typography.Text type='secondary'>{S.noDataScope}</Typography.Text>}
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={residentView.rows}
              rowKey={(row) => row.value}
              columns={[
                { title: S.value, key: 'value', render: (_: unknown, row) => residentValueLabel(residentView.criterion, row.value, S) },
                { title: S.residentsCount, key: 'count', render: (_: unknown, row) => row.count },
                { title: S.share, key: 'share', render: (_: unknown, row) => percent(row.percentage) },
              ]}
              summary={() => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>{S.total}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><strong>{residentView.total}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={2}>{residentView.total === 0 ? '' : '100.0%'}</Table.Summary.Cell>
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
            key: 'apartments', label: t.menu.apartments,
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
          <Field label={S.criterion}>
            <AppSelect
              value={apartmentCriterion}
              onChange={(e) => setApartmentCriterion(e.target.value as ApartmentStatsCriterion)}
            >
              <option value="STATUS">{S.optStatus}</option>
              <option value="FLOOR">{S.optFloor}</option>
              <option value="TYPE">{S.optType}</option>
              <option value="AREA">{S.optArea}</option>
            </AppSelect>
          </Field>
          <Button onClick={() => void loadApartments()} htmlType='button' type='primary'>{S.runStatistics}</Button>
        </div>
        {apartmentError && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={apartmentError}></Alert>}
        {apartmentView && apartmentView.empty && (
          <Typography.Text type='secondary'>{S.noApartmentData}</Typography.Text>
        )}
        {apartmentView && !apartmentView.empty && (
          <>
            <Typography.Text type='secondary'>
              {S.criterion}: {apartmentView.criterion} · {S.dataAsAt.replace('{when}', apartmentView.viewedAt)}
            </Typography.Text>
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 'max-content' }}
              dataSource={apartmentView.rows}
              rowKey={(row) => row.value}
              columns={[
                { title: S.value, key: 'value', render: (_: unknown, row) => apartmentValueLabel(apartmentView.criterion, row.value, S) },
                { title: S.apartmentsCount, key: 'count', render: (_: unknown, row) => row.count },
                { title: S.share, key: 'share', render: (_: unknown, row) => percent(row.percentage) },
              ]}
              summary={() => (
                <Table.Summary>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>{S.total}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}><strong>{apartmentView.total}</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={2}>100.0%</Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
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
