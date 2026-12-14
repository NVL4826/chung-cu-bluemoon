import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import Field from '../components/Field';
import { Alert, Button, Card, Input, Typography, Table, Checkbox } from 'antd';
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

  async function onPreview(event: FormEvent) {
    event.preventDefault();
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
      setSuccess(`Residency profile exported (${format}).`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Residency Profiles</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={success}></Alert>}

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Build profile</Typography.Title>
        <form onSubmit={onPreview} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Scope">
            <AppSelect value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as Scope })}>
              <option value="ALL">All apartments</option>
              <option value="APARTMENT">One apartment</option>
              <option value="HOUSEHOLD">One household</option>
              <option value="RESIDENT">One resident</option>
            </AppSelect>
          </Field>
          {form.scope === 'APARTMENT' && (
            <Field label="Apartment">
              <AppSelect value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: Number(e.target.value) })} required>
                {apartments.map((a) => <option key={a.id} value={a.id}>{a.apartmentNumber}</option>)}
              </AppSelect>
            </Field>
          )}
          {form.scope === 'HOUSEHOLD' && (
            <Field label="Household">
              <AppSelect value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
                ))}
              </AppSelect>
            </Field>
          )}
          {form.scope === 'RESIDENT' && (
            <Field label="Resident">
              <AppSelect value={form.residentId} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
                {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
              </AppSelect>
            </Field>
          )}
          <Field label="From date">
            <Input type="date" value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} required />
          </Field>
          <Field label="To date">
            <Input type="date" value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} required />
          </Field>
          <Field label="Agency name">
            <Input value={form.agencyName} onChange={(e) => setForm({ ...form, agencyName: e.target.value })} />
          </Field>
          <Field label="Document number">
            <Input value={form.documentNumber} onChange={(e) => setForm({ ...form, documentNumber: e.target.value })} />
          </Field>
          <Checkbox
            checked={form.includeContact}
            onChange={(e) => setForm({ ...form, includeContact: e.target.checked })}>Include contact
                      </Checkbox>
          <Checkbox
            checked={form.includeChangeReason}
            onChange={(e) => setForm({ ...form, includeChangeReason: e.target.checked })}>Include change reason
                      </Checkbox>
          <Button htmlType='submit' type='primary'>Preview profile</Button>
        </form>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap'
        }}>
          <Button onClick={() => void onExport('CSV')} htmlType='button'>Export CSV</Button>
          <Button onClick={() => void onExport('PRINT')} htmlType='button'>Export PRINT</Button>
        </div>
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
            Period: {profile.fromDate ?? ''} to {profile.toDate ?? ''} · Agency: {profile.agencyName ?? '—'} ·
            Document: {profile.documentNumber ?? '—'} · Created by: {profile.createdBy ?? '—'}
          </p>
          <p>
            Apartments: {profile.apartmentCount} · Households: {profile.householdCount} · Member rows:{' '}
            {profile.memberRowCount} · Distinct residents: {profile.distinctResidentCount}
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
                Apartment {block.apartmentNumber ?? ''} ({block.code ?? '—'})
              </Typography.Title>
              <p>
                Area: {block.areaM2 ?? '—'} m² · Floor: {block.floor ?? '—'} · Type: {block.type ?? '—'} ·
                Status at end: {block.statusAtEnd ?? '—'}
              </p>
              {block.owners.length > 0 && (
                <>
                  <h4>Owners</h4>
                  <Table
                    columns={[{
                      title: 'Name',
                      key: 'c0',
                      render: (_, owner) => <>{owner.name}</>
                    }, {
                      title: 'Type',
                      key: 'c1',
                      render: (_, owner) => <>{owner.ownerType ?? ''}</>
                    }, {
                      title: 'Phone',
                      key: 'c2',
                      render: (_, owner) => <>{owner.phoneNumber ?? '—'}</>
                    }, {
                      title: 'Email',
                      key: 'c3',
                      render: (_, owner) => <>{owner.email ?? '—'}</>
                    }, {
                      title: 'Start',
                      key: 'c4',
                      render: (_, owner) => <>{owner.startDate ?? ''}</>
                    }, {
                      title: 'End',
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
                    Household {household.householdId ?? ''} — {household.headName ?? '—'} ({household.statusAtEnd ?? '—'})
                  </h4>
                  <p>
                    {household.phoneNumber ? `Phone: ${household.phoneNumber} · ` : ''}
                    {household.email ? `Email: ${household.email}` : ''}
                  </p>
                  <Table
                    columns={[{
                      title: 'Full name',
                      key: 'c0',
                      render: (_, member) => <>{member.fullName}</>
                    }, {
                      title: 'Birth year',
                      key: 'c1',
                      render: (_, member) => <>{member.birthYear ?? ''}</>
                    }, {
                      title: 'Gender',
                      key: 'c2',
                      render: (_, member) => <>{member.gender ?? ''}</>
                    }, {
                      title: 'Head',
                      key: 'c3',
                      render: (_, member) => <>{member.head ? 'Yes' : 'No'}</>
                    }, {
                      title: 'Status at end',
                      key: 'c4',
                      render: (_, member) => <>{member.statusAtEnd ?? ''}</>
                    }, {
                      title: 'Planned end',
                      key: 'c5',
                      render: (_, member) => <>{member.plannedEndDate ?? member.currentTemporaryStart ?? ''}</>
                    }, {
                      title: 'Departure',
                      key: 'c6',
                      render: (_, member) => <>{member.departureChange ? `${member.departureChange} (${member.departureDate ?? ''})` : ''}</>
                    }, {
                      title: 'Changes',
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
            <Field label="Page size">
              <AppSelect value={pageSize} onChange={(e) => void onPageSizeChange(Number(e.target.value))}>
                {[5, 10, 20].map((s) => <option key={s} value={s}>{s}</option>)}
              </AppSelect>
            </Field>
            <Button disabled={page === 0} onClick={() => void onPageChange(page - 1)} htmlType='button' size='small'>Previous</Button>
            <span>Page {page + 1} · {profile.apartmentCount} apartments total</span>
            <Button
              disabled={(page + 1) * pageSize >= profile.apartmentCount} onClick={() => void onPageChange(page + 1)}
              htmlType='button'
              size='small'
            >
              Next
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
