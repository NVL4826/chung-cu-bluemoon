import { useCallback, useState } from 'react';
import { Link } from 'react-router';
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
import { Alert, Button, Card, Flex, Table, Tabs, Typography } from 'antd';

export function residentValueLabel(criterion: ResidentStatsCriterion, value: string, lb: Record<string, string>): string {
  const unknown = (lb.unknownValue ?? '{value}').replace('{value}', value);
  if (criterion === 'AGE') {
    switch (value) {
      case 'AGE_0_5': return lb.age0_5;
      case 'AGE_6_17': return lb.age6_17;
      case 'AGE_18_59': return lb.age18_59;
      case 'AGE_60_PLUS': return lb.age60Plus;
      default: return unknown;
    }
  }
  if (criterion === 'GENDER') {
    switch (value) {
      case 'MALE': return lb.genderMale;
      case 'FEMALE': return lb.genderFemale;
      case 'OTHER': return lb.genderOther;
      default: return unknown;
    }
  }
  switch (value) {
    case 'PERMANENT': return lb.resPermanent;
    case 'TEMPORARY_RESIDENCE': return lb.resTemporary;
    case 'TEMPORARY_ABSENCE': return lb.resAbsence;
    case 'MOVED_OUT': return lb.resMovedOut;
    case 'DECEASED': return lb.resDeceased;
    default: return unknown;
  }
}

export function apartmentValueLabel(criterion: ApartmentStatsCriterion, value: string, lb: Record<string, string>): string {
  const unknown = (lb.unknownValue ?? '{value}').replace('{value}', value);
  if (criterion === 'STATUS') {
    if (value === 'OCCUPIED') return lb.aptOccupied;
    if (value === 'EMPTY') return lb.aptEmpty;
    return unknown;
  }
  if (criterion === 'AREA') {
    switch (value) {
      case 'UNDER_50': return lb.areaUnder50;
      case 'FROM_50_TO_UNDER_100': return lb.area50_100;
      case 'FROM_100_TO_UNDER_150': return lb.area100_150;
      default:
        return value.includes('150') ? lb.area150Plus : unknown;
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
  const [ageNotice, setAgeNotice] = useState(false);

  const [apartmentCriterion, setApartmentCriterion] = useState<ApartmentStatsCriterion>('STATUS');
  const [apartmentView, setApartmentView] = useState<ApartmentStatsView | null>(null);
  const [apartmentError, setApartmentError] = useState<string | null>(null);

  const loadResidents = useCallback(async () => {
    setResidentError(null);
    setAgeNotice(false);
    try {
      setResidentView(await nv01StatisticsService.residents(residentCriterion, residentScope));
    } catch (err) {
      setResidentView(null);
      setResidentError(errorMessage(err));
    }
  }, [residentCriterion, residentScope]);

  const loadApartments = useCallback(async () => {
    setApartmentError(null);
    try {
      setApartmentView(await nv01StatisticsService.apartments(apartmentCriterion));
    } catch (err) {
      setApartmentView(null);
      setApartmentError(errorMessage(err));
    }
  }, [apartmentCriterion]);

  const residentCriterionLabel = (criterion: string): string => {
    switch (criterion) {
      case 'AGE': return S.age;
      case 'GENDER': return S.gender;
      case 'RESIDENCY_STATUS': return S.residencyStatus;
      default: return criterion;
    }
  };
  const residentScopeLabel = (scope: string): string => {
    switch (scope) {
      case 'RESIDING': return S.currentlyResiding;
      case 'ENDED': return S.scopeEnded;
      case 'ALL': return t.common.all;
      default: return scope;
    }
  };
  const apartmentCriterionLabel = (criterion: string): string => {
    switch (criterion) {
      case 'STATUS': return S.optStatus;
      case 'FLOOR': return S.optFloor;
      case 'TYPE': return S.optType;
      case 'AREA': return S.optArea;
      default: return criterion;
    }
  };
  const residentValueColumn = residentCriterion === 'AGE' ? S.valueAge
    : residentCriterion === 'GENDER' ? S.valueGender : S.valueResidencyStatus;
  const apartmentValueColumn = apartmentCriterion === 'STATUS' ? S.valueStatus
    : apartmentCriterion === 'FLOOR' ? S.valueFloor
    : apartmentCriterion === 'TYPE' ? S.valueType : S.valueArea;

  return (
    <div>
      <PageHeader title={t.menu.populationStatistics} />

      <Tabs
        defaultActiveKey="residents"
        items={[
          {
            key: 'residents', label: S.residentsTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <Flex gap={12} align="flex-end" wrap="wrap">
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
                          setAgeNotice(true);
                        }
                      }}
                    >
                      <option value="RESIDING">{S.currentlyResiding}</option>
                      <option value="ENDED">{S.scopeEnded}</option>
                      <option value="ALL">{t.common.all}</option>
                    </AppSelect>
                  </Field>
                  <Button onClick={() => void loadResidents()} htmlType="button" type="primary">{S.runStatistics}</Button>
                </Flex>
                {ageNotice && <Alert type="info" showIcon style={{ marginTop: 12 }} title={S.ageSwitchNotice} />}
                {residentError && <Alert type="error" showIcon style={{ marginTop: 12 }} title={residentError} />}
                {residentView && (
                  <div style={{ marginTop: 16, maxWidth: 720 }}>
                    <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                      {S.criterionScopeLine
                        .replace('{criterion}', residentCriterionLabel(residentView.criterion))
                        .replace('{scope}', residentScopeLabel(residentView.scope))
                        .replace('{when}', residentView.viewedAt)}
                    </Typography.Text>
                    {residentView.total === 0 && <Typography.Text type="secondary">{S.noDataScope}</Typography.Text>}
                    <Table
                      size="small"
                      pagination={false}
                      scroll={{ x: 'max-content' }}
                      dataSource={residentView.rows}
                      rowKey={(row) => row.value}
                      columns={[
                        { title: residentValueColumn, key: 'value', render: (_: unknown, row) => residentValueLabel(residentView.criterion, row.value, S) },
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
                  </div>
                )}
              </Card>
            ),
          },
          {
            key: 'apartments', label: S.apartmentsTab,
            children: (
              <Card style={{ marginBottom: 18 }}>
                <Flex gap={12} align="flex-end" wrap="wrap">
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
                  <Button onClick={() => void loadApartments()} htmlType="button" type="primary">{S.runStatistics}</Button>
                </Flex>
                {apartmentError && <Alert type="error" showIcon style={{ marginTop: 12 }} title={apartmentError} />}
                {apartmentView && apartmentView.empty && (
                  <Flex gap={8} align="center" style={{ marginTop: 16 }}>
                    <Typography.Text type="secondary">{S.noApartmentData}</Typography.Text>
                    <Link to="/apartments"><Button size="small" htmlType="button">{S.addApartment}</Button></Link>
                  </Flex>
                )}
                {apartmentView && !apartmentView.empty && (
                  <div style={{ marginTop: 16, maxWidth: 720 }}>
                    <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                      {S.criterion}: {apartmentCriterionLabel(apartmentView.criterion)} · {S.dataAsAt.replace('{when}', apartmentView.viewedAt)}
                    </Typography.Text>
                    <Table
                      size="small"
                      pagination={false}
                      scroll={{ x: 'max-content' }}
                      dataSource={apartmentView.rows}
                      rowKey={(row) => row.value}
                      columns={[
                        { title: apartmentValueColumn, key: 'value', render: (_: unknown, row) => apartmentValueLabel(apartmentView.criterion, row.value, S) },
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
                  </div>
                )}
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
