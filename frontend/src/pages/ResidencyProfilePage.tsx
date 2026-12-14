import { useCallback, useEffect, useState } from 'react';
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
import { Alert, Button, Card, Form, Input, Typography, Table, Checkbox } from 'antd';
type Scope = 'ALL' | 'APARTMENT' | 'HOUSEHOLD' | 'RESIDENT';

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ResidencyProfilePage() {
  const { t } = useLocale();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [form, setForm] = useState({
    scope: 'ALL' as Scope,
    apartmentId: 0,
    householdId: 0,
    residentId: 0,
    fromDate: '',
    toDate: '',
    agencyName: '',
    documentNumber: '',
    includeContact: true,
    includeChangeReason: false,
  });
  const [profile, setProfile] = useState<ResidencyProfile | null>(null);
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
        setApartments(apts);
        setHouseholds(householdsAll);
        setResidents(residentsAll);
        setForm((current) => ({
          ...current,
          apartmentId: current.apartmentId || apts[0]?.id || 0,
          householdId: current.householdId || householdsAll[0]?.id || 0,
          residentId: current.residentId || residentsAll[0]?.id || 0,
        }));
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, []);

  const buildParams = useCallback((targetPage?: number, targetSize?: number): ResidencyProfileParams => ({
    scope: form.scope,
    ...(form.scope === 'APARTMENT' ? { apartmentId: form.apartmentId } : {}),
    ...(form.scope === 'HOUSEHOLD' ? { householdId: form.householdId } : {}),
    ...(form.scope === 'RESIDENT' ? { residentId: form.residentId } : {}),
    fromDate: form.fromDate,
    toDate: form.toDate,
    agencyName: form.agencyName ? form.agencyName : undefined,
    documentNumber: form.documentNumber ? form.documentNumber : undefined,
    includeContact: form.includeContact,
    includeChangeReason: form.includeChangeReason,
    ...(targetPage !== undefined ? { page: targetPage, size: targetSize } : {}),
  }), [form]);

  async function loadPreview(targetPage = page, targetSize = pageSize) {
    setError(null);
    setSuccess(null);
    try {
      setProfile(await residencyProfileService.preview(buildParams(targetPage, targetSize)));
    } catch (err) {
      setProfile(null);
      setError(errorMessage(err));
    }
  }

  async function previewNow() {
    setPage(0);
    await loadPreview(0, pageSize);
  }

  async function onPageChange(nextPage: number) {
    setPage(nextPage);
    await loadPreview(nextPage, pageSize);
  }

  async function onPageSizeChange(nextSize: number) {
    setPageSize(nextSize);
    setPage(0);
    await loadPreview(0, nextSize);
  }

  async function onExport(format: 'CSV' | 'PRINT') {
    setError(null);
    setSuccess(null);
    try {
      const blob = await residencyProfileService.exportProfile({ ...buildParams(), format });
      download(blob, format === 'PRINT' ? 'residency-profile.txt' : 'residency-profile.csv');
      setSuccess(t.pages.residencyProfiles.exported.replace('{format}', format));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader
        title={t.menu.residencyProfiles}
        extra={
          <>
            <Button onClick={() => void onExport('CSV')} htmlType='button'>{t.pages.residencyProfiles.exportCsv}</Button>
            <Button onClick={() => void onExport('PRINT')} htmlType='button'>{t.pages.residencyProfiles.exportPrint}</Button>
          </>
        }
      />
      {error && <Alert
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

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>{t.pages.residencyProfiles.buildProfile}</Typography.Title>
        <Form layout="vertical" onFinish={() => void previewNow()} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label={t.pages.residencyProfiles.scope}>
            <AppSelect value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as Scope })}>
              <option value="ALL">{t.pages.residencyProfiles.allApartments}</option>
              <option value="APARTMENT">{t.pages.residencyProfiles.oneApartment}</option>
              <option value="HOUSEHOLD">{t.pages.residencyProfiles.oneHousehold}</option>
              <option value="RESIDENT">{t.pages.residencyProfiles.oneResident}</option>
            </AppSelect>
          </Field>
          {form.scope === 'APARTMENT' && (
            <Field label={t.common.apartment}>
              <AppSelect value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: Number(e.target.value) })} required>
                {apartments.map((a) => <option key={a.id} value={a.id}>{a.apartmentNumber}</option>)}
              </AppSelect>
            </Field>
          )}
          {form.scope === 'HOUSEHOLD' && (
            <Field label={t.common.household}>
              <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
                ))}
              </AppSelect>
            </Field>
          )}
          {form.scope === 'RESIDENT' && (
            <Field label={t.common.resident}>
              <AppSelect value={form.residentId} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
                {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
              </AppSelect>
            </Field>
          )}
          <Field label={t.pages.residencyProfiles.fromDate}>
            <AppDatePicker value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} required />
          </Field>
          <Field label={t.pages.residencyProfiles.toDate}>
            <AppDatePicker value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} required />
          </Field>
          <Field label={t.pages.residencyProfiles.agencyName}>
            <Input value={form.agencyName} onChange={(e) => setForm({ ...form, agencyName: e.target.value })} />
          </Field>
          <Field label={t.pages.residencyProfiles.documentNumber}>
            <Input value={form.documentNumber} onChange={(e) => setForm({ ...form, documentNumber: e.target.value })} />
          </Field>
          <Checkbox
            checked={form.includeContact}
            onChange={(e) => setForm({ ...form, includeContact: e.target.checked })}>{t.pages.residencyProfiles.includeContact}
                      </Checkbox>
          <Checkbox
            checked={form.includeChangeReason}
            onChange={(e) => setForm({ ...form, includeChangeReason: e.target.checked })}>{t.pages.residencyProfiles.includeChangeReason}
                      </Checkbox>
          <Button htmlType='submit' type='primary'>{t.pages.residencyProfiles.previewProfile}</Button>
        </Form>
      </Card>

      {profile && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{profile.scopeLabel ?? profile.scope}</Typography.Title>
          <p>
            {t.pages.residencyProfiles.period}: {profile.fromDate ?? ''} {t.pages.residencyProfiles.to} {profile.toDate ?? ''} · {t.pages.residencyProfiles.agency}: {profile.agencyName ?? '—'} ·
            {t.pages.residencyProfiles.document}: {profile.documentNumber ?? '—'} · {t.pages.residencyProfiles.createdBy}: {profile.createdBy ?? '—'}
          </p>
          <p>
            {t.pages.residencyProfiles.apartmentsCount}: {profile.apartmentCount} · {t.menu.households}: {profile.householdCount} · {t.pages.residencyProfiles.memberRows}:{' '}
            {profile.memberRowCount} · {t.pages.residencyProfiles.distinctResidents}: {profile.distinctResidentCount}
          </p>

          {profile.apartments.map((block) => (
            <Card key={block.apartmentId ?? block.apartmentNumber} style={{
              marginBottom: 18
            }}>
              <Typography.Title
                level={3}
                style={{
                  marginTop: 0
                }}>
                {t.common.apartment} {block.apartmentNumber ?? ''} ({block.code ?? '—'})
              </Typography.Title>
              <p>
                {t.pages.residencyProfiles.area}: {block.areaM2 ?? '—'} m² · {t.pages.residencyProfiles.floor}: {block.floor ?? '—'} · {t.common.type}: {block.type ?? '—'} ·
                {t.pages.residencyProfiles.statusAtEnd}: {block.statusAtEnd ?? '—'}
              </p>
              {block.owners.length > 0 && (
                <>
                  <h4>{t.pages.residencyProfiles.owners}</h4>
                  <Table
                    columns={[{
                      title: t.common.name,
                      key: 'c0',
                      render: (_, owner) => <>{owner.name}</>
                    }, {
                      title: t.common.type,
                      key: 'c1',
                      render: (_, owner) => <>{owner.ownerType ?? ''}</>
                    }, {
                      title: t.common.phone,
                      key: 'c2',
                      render: (_, owner) => <>{owner.phoneNumber ?? '—'}</>
                    }, {
                      title: t.common.email,
                      key: 'c3',
                      render: (_, owner) => <>{owner.email ?? '—'}</>
                    }, {
                      title: t.pages.residencyProfiles.start,
                      key: 'c4',
                      render: (_, owner) => <>{owner.startDate ?? ''}</>
                    }, {
                      title: t.pages.residencyProfiles.end,
                      key: 'c5',
                      render: (_, owner) => <>{owner.endDate ?? ''}</>
                    }]}
                    dataSource={block.owners}
                    rowKey={(_owner, i) => String(i)}
                    pagination={false}
                    size='small'
                    scroll={{
                      x: 'max-content'
                    }}></Table>
                </>
              )}
              {block.households.map((household) => (
                <div key={household.householdId}>
                  <h4>
                    {t.common.household} {household.householdId ?? ''} — {household.headName ?? '—'} ({household.statusAtEnd ?? '—'})
                  </h4>
                  <p>
                    {household.phoneNumber ? `Phone: ${household.phoneNumber} · ` : ''}
                    {household.email ? `Email: ${household.email}` : ''}
                  </p>
                  <Table
                    columns={[{
                      title: t.pages.residencyProfiles.fullName,
                      key: 'c0',
                      render: (_, member) => <>{member.fullName}</>
                    }, {
                      title: t.pages.residencyProfiles.birthYear,
                      key: 'c1',
                      render: (_, member) => <>{member.birthYear ?? ''}</>
                    }, {
                      title: t.pages.residencyProfiles.gender,
                      key: 'c2',
                      render: (_, member) => <>{member.gender ?? ''}</>
                    }, {
                      title: t.pages.residencyProfiles.head,
                      key: 'c3',
                      render: (_, member) => <>{member.head ? t.common.yes : t.common.no}</>
                    }, {
                      title: t.pages.residencyProfiles.statusAtEnd,
                      key: 'c4',
                      render: (_, member) => <>{member.statusAtEnd ?? ''}</>
                    }, {
                      title: t.pages.residencyProfiles.plannedEnd,
                      key: 'c5',
                      render: (_, member) => <>{member.plannedEndDate ?? member.currentTemporaryStart ?? ''}</>
                    }, {
                      title: t.pages.residencyProfiles.departure,
                      key: 'c6',
                      render: (_, member) => <>{member.departureChange ? `${member.departureChange} (${member.departureDate ?? ''})` : ''}</>
                    }, {
                      title: t.pages.residencyProfiles.changes,
                      key: 'c7',

                      render: (_, member) => <>
                        {(member.changes ?? []).map((change, i) => (
                          <div key={i}>
                            {change.changeType} ({change.startDate ?? ''} - {change.endDate ?? ''})
                            {form.includeChangeReason && change.reason ? ` · ${change.reason}` : ''}
                          </div>
                        ))}
                      </>
                    }]}
                    dataSource={household.members}
                    rowKey={(member) => String(member.residentId ?? '')}
                    pagination={false}
                    size='small'
                    scroll={{
                      x: 'max-content'
                    }}></Table>
                </div>
              ))}
            </Card>
          ))}

          <div style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            marginTop: 12,
            fontSize: 14
          }}>
            <Field label={t.pages.residencyProfiles.pageSize}>
              <AppSelect value={pageSize} onChange={(e) => void onPageSizeChange(Number(e.target.value))}>
                {[5, 10, 20].map((s) => <option key={s} value={s}>{s}</option>)}
              </AppSelect>
            </Field>
            <Button disabled={page === 0} onClick={() => void onPageChange(page - 1)} htmlType='button' size='small'>{t.common.previous}</Button>
            <span>{t.pages.residencyProfiles.pageTotal.replace('{page}', String(page + 1)).replace('{total}', String(profile.apartmentCount))}</span>
            <Button
              disabled={(page + 1) * pageSize >= profile.apartmentCount} onClick={() => void onPageChange(page + 1)}
              htmlType='button'
              size='small'
            >
              {t.common.next}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
