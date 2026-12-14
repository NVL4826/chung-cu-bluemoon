import { useCallback, useEffect, useMemo, useState } from 'react';
import { residencyProfileService, type ResidencyProfileParams } from '../services/residencyProfile.service';
import { apartmentService } from '../services/apartment.service';
import { householdService, residentService } from '../services/household.service';
import { errorMessage } from '../services/api';

import type {
  Apartment,
  Household,
  Resident,
  ResidencyProfile,
} from '../types/domain';

import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { changeTypeLabel, genderLabel, residencyStatusLabel, todayIso } from '../i18n/labels';
import { Alert, Button, Card, Checkbox, Descriptions, Flex, Form, Input, Table, Typography } from 'antd';

type Scope = 'ALL' | 'APARTMENT' | 'HOUSEHOLD' | 'RESIDENT';

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function currentMonthRange(): { fromDate: string; toDate: string } {
  const today = todayIso();
  return { fromDate: `${today.slice(0, 8)}01`, toDate: today };
}

export default function ResidencyProfilePage() {
  const { t } = useLocale();
  const RP = t.pages.residencyProfiles;
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [form, setForm] = useState({
    scope: '' as Scope | '',
    apartmentId: 0,
    householdId: 0,
    residentId: 0,
    ...currentMonthRange(),
    agencyName: '',
    documentNumber: '',
    includeContact: true,
    includeHouseholdContact: true,
    includeOwnerContact: true,
    includeRecordedBy: true,
    includeChangeReason: false,
  });
  const [scopeError, setScopeError] = useState<string | null>(null);
  const [fromError, setFromError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ResidencyProfile | null>(null);
  const [snapshotParams, setSnapshotParams] = useState<ResidencyProfileParams | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    (async () => {
      try {
        const [apts, householdsAll, residentsAll] = await Promise.all([
          apartmentService.listAll(),
          householdService.listAll(),
          residentService.listAll({ scope: 'ALL' }),
        ]);
        setApartments(Array.isArray(apts) ? apts : []);
        setHouseholds(Array.isArray(householdsAll) ? householdsAll : []);
        setResidents(Array.isArray(residentsAll) ? residentsAll : []);
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, []);

  const coreParams = useCallback((target?: { page: number; size: number }): ResidencyProfileParams => ({
    scope: form.scope,
    ...(form.scope === 'APARTMENT' ? { apartmentId: form.apartmentId } : {}),
    ...(form.scope === 'HOUSEHOLD' ? { householdId: form.householdId } : {}),
    ...(form.scope === 'RESIDENT' ? { residentId: form.residentId } : {}),
    fromDate: form.fromDate,
    toDate: form.toDate,
    agencyName: form.agencyName ? form.agencyName : undefined,
    documentNumber: form.documentNumber ? form.documentNumber : undefined,
    includeContact: form.includeContact,
    includeHouseholdContact: form.includeHouseholdContact,
    includeOwnerContact: form.includeOwnerContact,
    includeRecordedBy: form.includeRecordedBy,
    includeChangeReason: form.includeChangeReason,
    ...(target ? { page: target.page, size: target.size } : {}),
  }), [form]);

  const isStale = useMemo(() => {
    if (!profile || !snapshotParams) return false;
    const current = coreParams();
    return JSON.stringify(current) !== JSON.stringify({
      ...snapshotParams,
      page: undefined, size: undefined, format: undefined,
    });
  }, [profile, snapshotParams, coreParams]);

  function validate(): boolean {
    setScopeError(null);
    setFromError(null);
    setToError(null);
    let ok = true;
    if (!form.scope) {
      setScopeError(RP.selectScopeRequired);
      ok = false;
    }
    if (form.fromDate && form.toDate && form.fromDate > form.toDate) {
      setFromError(RP.periodInvalidFromAfterTo);
      ok = false;
    }
    if (form.toDate && form.toDate > todayIso()) {
      setToError(RP.periodInvalidToFuture);
      ok = false;
    }
    return ok;
  }

  async function loadPreview(targetPage = page, targetSize = pageSize, silent = false) {
    if (!silent && !validate()) return;
    setError(null);
    setSuccess(null);
    try {
      const params = coreParams({ page: targetPage, size: targetSize });
      const loaded = await residencyProfileService.preview(params);
      setProfile(loaded);
      if (targetPage === 0) {
        const { page: _p, size: _s, ...core } = params;
        setSnapshotParams(core);
      }
    } catch (err) {
      setProfile(null);
      setSnapshotParams(null);
      setError(errorMessage(err));
    }
  }

  async function previewNow() {
    setPage(0);
    await loadPreview(0, pageSize);
  }

  async function onPageChange(nextPage: number) {
    setPage(nextPage);
    await loadPreview(nextPage, pageSize, true);
  }

  async function onPageSizeChange(nextSize: number) {
    setPageSize(nextSize);
    setPage(0);
    await loadPreview(0, nextSize, true);
  }

  async function onExport(format: 'CSV' | 'PRINT') {
    if (!profile || !snapshotParams || isStale) return;
    setError(null);
    setSuccess(null);
    try {
      const blob = await residencyProfileService.exportProfile({ ...snapshotParams, format });
      download(blob, format === 'PRINT' ? 'residency-profile.txt' : 'residency-profile.csv');
      setSuccess(RP.exportedSummary
        .replace('{format}', format === 'PRINT' ? RP.exportPrint : RP.exportCsv)
        .replace('{period}', `${snapshotParams.fromDate} – ${snapshotParams.toDate}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const exportDisabled = !profile || isStale;
  const totalPages = profile ? Math.max(1, Math.ceil(profile.apartmentCount / pageSize)) : 1;
  const scopeLabelOf = (value?: string | null): string => {
    switch (value) {
      case 'OCCUPIED': return t.pages.apartments.occupied;
      case 'EMPTY': return t.pages.apartments.empty;
      case 'ACTIVE': return t.pages.households.statusActive;
      case 'ENDED': return t.pages.households.statusEnded;
      default: return residencyStatusLabel(t, value);
    }
  };
  const ownerTypeText = (value?: string | null): string =>
    value === 'INDIVIDUAL' ? t.pages.apartments.ownerIndividual
    : value === 'ORGANIZATION' ? t.pages.apartments.ownerOrganization
    : (value ?? '');

  const pager = profile ? (
    <Flex gap={10} align="center" wrap="wrap" style={{ marginBottom: 12 }}>
      <Field label={RP.pageSize}>
        <AppSelect value={pageSize} onChange={(e) => void onPageSizeChange(Number(e.target.value))}>
          {[5, 10, 20].map((s) => <option key={s} value={s}>{s}</option>)}
        </AppSelect>
      </Field>
      <Button disabled={page === 0} onClick={() => void onPageChange(page - 1)} htmlType="button" size="small">{t.common.previous}</Button>
      <Typography.Text>
        {RP.pageTotal.replace('{page}', String(page + 1)).replace('{totalPages}', String(totalPages)).replace('{total}', String(profile.apartmentCount))}
      </Typography.Text>
      <Button disabled={page + 1 >= totalPages} onClick={() => void onPageChange(page + 1)} htmlType="button" size="small">{t.common.next}</Button>
    </Flex>
  ) : null;

  return (
    <div>
      <PageHeader title={t.menu.residencyProfiles} />
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Card style={{ marginBottom: 18 }}>
        <Typography.Title level={2} style={{ marginTop: 0 }}>{RP.buildProfile}</Typography.Title>
        <Form layout="vertical" onFinish={() => void previewNow()} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}>
          <Field label={RP.scope} error={scopeError ?? undefined}>
            <AppSelect value={form.scope || undefined} placeholder={RP.scopePlaceholder} onChange={(e) => setForm({ ...form, scope: e.target.value as Scope })}>
              <option value="ALL">{RP.allApartments}</option>
              <option value="APARTMENT">{RP.oneApartment}</option>
              <option value="HOUSEHOLD">{RP.oneHousehold}</option>
              <option value="RESIDENT">{RP.oneResident}</option>
            </AppSelect>
          </Field>
          {form.scope === 'APARTMENT' && (
            <Field label={t.common.apartment}>
              <AppSelect value={form.apartmentId || undefined} placeholder={t.common.apartment} onChange={(e) => setForm({ ...form, apartmentId: Number(e.target.value) })} required>
                {apartments.map((a) => <option key={a.id} value={a.id}>{a.apartmentNumber}</option>)}
              </AppSelect>
            </Field>
          )}
          {form.scope === 'HOUSEHOLD' && (
            <Field label={t.common.household}>
              <AppSelect value={form.householdId || undefined} placeholder={t.common.household} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
                ))}
              </AppSelect>
            </Field>
          )}
          {form.scope === 'RESIDENT' && (
            <Field label={t.common.resident}>
              <AppSelect value={form.residentId || undefined} placeholder={t.common.resident} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
                {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
              </AppSelect>
            </Field>
          )}
          <Field label={RP.fromDate} error={fromError ?? undefined}>
            <AppDatePicker value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} required />
          </Field>
          <Field label={RP.toDate} error={toError ?? undefined}>
            <AppDatePicker value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} required />
          </Field>
          <Field label={RP.agencyName}>
            <Input value={form.agencyName} onChange={(e) => setForm({ ...form, agencyName: e.target.value })} />
          </Field>
          <Field label={RP.documentNumber}>
            <Input value={form.documentNumber} onChange={(e) => setForm({ ...form, documentNumber: e.target.value })} />
          </Field>
          <Checkbox checked={form.includeChangeReason} onChange={(e) => setForm({ ...form, includeChangeReason: e.target.checked })}>{RP.includeChangeReason}</Checkbox>
          <Checkbox checked={form.includeContact} onChange={(e) => setForm({ ...form, includeContact: e.target.checked })}>{RP.includeContact}</Checkbox>
          <Checkbox checked={form.includeHouseholdContact} onChange={(e) => setForm({ ...form, includeHouseholdContact: e.target.checked })}>{RP.includeHouseholdContact}</Checkbox>
          <Checkbox checked={form.includeOwnerContact} onChange={(e) => setForm({ ...form, includeOwnerContact: e.target.checked })}>{RP.includeOwnerContact}</Checkbox>
          <Checkbox checked={form.includeRecordedBy} onChange={(e) => setForm({ ...form, includeRecordedBy: e.target.checked })}>{RP.includeRecordedBy}</Checkbox>
          <Button htmlType="submit" type="primary">{RP.previewProfile}</Button>
        </Form>
      </Card>

      {profile && (
        <Card style={{ marginBottom: 18 }}>
          <Flex justify="space-between" align="flex-start" wrap="wrap" gap={12} style={{ marginBottom: 12 }}>
            <Typography.Title level={2} style={{ marginTop: 0, marginBottom: 0 }}>{profile.scopeLabel ?? profile.scope}</Typography.Title>
            <Flex gap={8}>
              <Button disabled={exportDisabled} onClick={() => void onExport('CSV')} htmlType="button">{RP.exportCsv}</Button>
              <Button disabled={exportDisabled} onClick={() => void onExport('PRINT')} htmlType="button">{RP.exportPrint}</Button>
            </Flex>
          </Flex>
          {isStale && <Alert type="warning" showIcon style={{ marginBottom: 12 }} title={RP.stalePreview} />}
          {!profile && <Typography.Text>{RP.exportAfterPreview}</Typography.Text>}
          <Descriptions column={3} size="small" bordered style={{ marginBottom: 12 }}>
            <Descriptions.Item label={RP.period}>{profile.fromDate ?? ''} {RP.to} {profile.toDate ?? ''}</Descriptions.Item>
            <Descriptions.Item label={RP.createdAtLabel}>{profile.createdAt ? String(profile.createdAt).replace('T', ' ') : '—'}</Descriptions.Item>
            <Descriptions.Item label={RP.createdBy}>{profile.createdBy ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={RP.agency}>{profile.agencyName ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={RP.document}>{profile.documentNumber ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={RP.apartmentsCount}>{profile.apartmentCount}</Descriptions.Item>
            <Descriptions.Item label={t.menu.households}>{profile.householdCount}</Descriptions.Item>
            <Descriptions.Item label={RP.memberRows}>{profile.memberRowCount}</Descriptions.Item>
            <Descriptions.Item label={RP.distinctResidents}>{profile.distinctResidentCount}</Descriptions.Item>
          </Descriptions>
          <Typography.Text type="secondary" style={{ display: 'block' }}>{RP.noteHeadAtCreation}</Typography.Text>
          <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>{RP.notePlannedEnd}</Typography.Text>

          {pager}

          {profile.apartments.map((block) => (
            <div key={block.apartmentId ?? block.apartmentNumber} style={{ marginBottom: 24 }}>
              <Typography.Title level={3} style={{ marginTop: 0 }}>
                {t.common.apartment} {block.apartmentNumber ?? ''} ({block.code ?? '—'})
              </Typography.Title>
              <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                {RP.area}: {block.areaM2 ?? '—'} m² · {RP.floor}: {block.floor ?? '—'} · {t.common.type}: {block.type ?? '—'} · {RP.statusAtEnd}: {scopeLabelOf(block.statusAtEnd) || '—'}
              </Typography.Text>
              {snapshotParams?.scope !== 'RESIDENT' && block.owners.length > 0 && (
                <>
                  <Typography.Title level={4}>{RP.owners}</Typography.Title>
                  <Table
                    columns={[
                      {
                        title: t.common.name, key: 'c0',
                        render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.name}{owner.effectiveAtEnd ? ` · ${RP.effectiveAtEnd}` : ''}</>,
                      },
                      { title: t.common.type, key: 'c1', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{ownerTypeText(owner.ownerType)}</> },
                      ...(snapshotParams?.includeOwnerContact === false ? [] : [
                        { title: t.common.phone, key: 'c2', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.phoneNumber ?? '—'}</> },
                        { title: t.common.email, key: 'c3', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.email ?? '—'}</> },
                      ]),
                      { title: RP.start, key: 'c4', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.startDate ?? ''}</> },
                      { title: t.pages.apartments.effectiveEnd, key: 'c5', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.endDate ?? ''}</> },
                      ...(snapshotParams?.includeRecordedBy === false ? [] : [
                        { title: RP.includeRecordedBy, key: 'c6', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.createdBy ?? ''}</> },
                      ]),
                      ...(snapshotParams?.includeChangeReason === false ? [] : [
                        { title: RP.reason, key: 'c7', render: (_: unknown, owner: (typeof block.owners)[number]) => <>{owner.endReason ?? ''}</> },
                      ]),
                    ]}
                    dataSource={block.owners}
                    rowKey={(_owner, i) => String(i)}
                    pagination={false}
                    size="small"
                    scroll={{ x: 'max-content' }}
                  />
                </>
              )}
              {block.households.length === 0 && (
                <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>{RP.noHouseholdInPeriod}</Typography.Text>
              )}
              {block.households.map((household) => {
                const isResidentScope = snapshotParams?.scope === 'RESIDENT';
                const members = isResidentScope
                  ? household.members.filter((m) => m.residentId === snapshotParams?.residentId)
                  : household.members;
                return (
                  <div key={household.householdId} style={{ marginBottom: 16 }}>
                    <Typography.Title level={4}>
                      {isResidentScope
                        ? `${t.common.household} ${household.apartmentNumber ?? ''} — ${scopeLabelOf(household.statusAtEnd)}`
                        : `${t.common.household} ${household.householdId ?? ''} — ${household.headName ?? '—'} (${scopeLabelOf(household.statusAtEnd)})`}
                    </Typography.Title>
                    {!isResidentScope && snapshotParams?.includeHouseholdContact !== false && (
                      <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                        {household.phoneNumber ? `${t.common.phone}: ${household.phoneNumber} · ` : ''}
                        {household.email ? `${t.common.email}: ${household.email}` : ''}
                      </Typography.Text>
                    )}
                    <Table
                      columns={[
                        { title: RP.fullName, key: 'c0', render: (_: unknown, member: (typeof members)[number]) => <>{member.fullName}</> },
                        { title: RP.birthYear, key: 'c1', render: (_: unknown, member: (typeof members)[number]) => <>{member.birthYear ?? ''}</> },
                        { title: RP.gender, key: 'c2', render: (_: unknown, member: (typeof members)[number]) => <>{genderLabel(t, member.gender)}</> },
                        { title: RP.head, key: 'c3', render: (_: unknown, member: (typeof members)[number]) => <>{member.head ? t.common.yes : t.common.no}</> },
                        { title: RP.statusAtEnd, key: 'c4', render: (_: unknown, member: (typeof members)[number]) => <>{scopeLabelOf(member.statusAtEnd)}</> },
                        { title: RP.joinedAt, key: 'c5', render: (_: unknown, member: (typeof members)[number]) => <>{member.joinedAt ?? ''}</> },
                        { title: RP.currentTemporaryStart, key: 'c6', render: (_: unknown, member: (typeof members)[number]) => <>{member.currentTemporaryStart ?? ''}</> },
                        { title: RP.plannedEnd, key: 'c7', render: (_: unknown, member: (typeof members)[number]) => <>{member.plannedEndDate ?? ''}</> },
                        ...(snapshotParams?.includeContact === false ? [] : [
                          { title: t.common.phone, key: 'c8', render: (_: unknown, member: (typeof members)[number]) => <>{member.phoneNumber ?? ''}</> },
                          { title: t.common.email, key: 'c9', render: (_: unknown, member: (typeof members)[number]) => <>{member.email ?? ''}</> },
                        ]),
                        {
                          title: RP.departure, key: 'c10',
                          render: (_: unknown, member: (typeof members)[number]) => <>{member.departureChange ? `${changeTypeLabel(t, member.departureChange)} (${member.departureDate ?? ''})` : ''}</>,
                        },
                        {
                          title: RP.changes, key: 'c11',
                          render: (_: unknown, member: (typeof members)[number]) => (
                            <>
                              {(member.changes ?? []).map((change, i) => (
                                <div key={i}>
                                  {changeTypeLabel(t, change.changeType)} ({change.startDate ?? ''} - {change.endDate ?? ''})
                                  {snapshotParams?.includeChangeReason && change.reason ? ` · ${change.reason}` : ''}
                                  {snapshotParams?.includeRecordedBy && change.createdBy ? ` · ${RP.includeRecordedBy}: ${change.createdBy}` : ''}
                                </div>
                              ))}
                            </>
                          ),
                        },
                      ]}
                      dataSource={members}
                      rowKey={(member) => String(member.residentId ?? '')}
                      pagination={false}
                      size="small"
                      scroll={{ x: 'max-content' }}
                    />
                  </div>
                );
              })}
            </div>
          ))}

          {pager}
        </Card>
      )}
    </div>
  );
}
