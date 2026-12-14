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
import Field from '../components/Field';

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
      <h1 className="page-title">Residency Profiles</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>Build profile</h2>
        <form className="form-grid" onSubmit={onPreview}>
          <Field label="Scope">
            <select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as Scope })}>
              <option value="ALL">All apartments</option>
              <option value="APARTMENT">One apartment</option>
              <option value="HOUSEHOLD">One household</option>
              <option value="RESIDENT">One resident</option>
            </select>
          </Field>
          {form.scope === 'APARTMENT' && (
            <Field label="Apartment">
              <select value={form.apartmentId} onChange={(e) => setForm({ ...form, apartmentId: Number(e.target.value) })} required>
                {apartments.map((a) => <option key={a.id} value={a.id}>{a.apartmentNumber}</option>)}
              </select>
            </Field>
          )}
          {form.scope === 'HOUSEHOLD' && (
            <Field label="Household">
              <select value={form.householdId} onChange={(e) => setForm({ ...form, householdId: Number(e.target.value) })} required>
                {households.map((h) => (
                  <option key={h.id} value={h.id}>{h.householdCode}{h.apartmentNumber ? ` (${h.apartmentNumber})` : ''}</option>
                ))}
              </select>
            </Field>
          )}
          {form.scope === 'RESIDENT' && (
            <Field label="Resident">
              <select value={form.residentId} onChange={(e) => setForm({ ...form, residentId: Number(e.target.value) })} required>
                {residents.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
              </select>
            </Field>
          )}
          <Field label="From date">
            <input type="date" value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} required />
          </Field>
          <Field label="To date">
            <input type="date" value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} required />
          </Field>
          <Field label="Agency name">
            <input value={form.agencyName} onChange={(e) => setForm({ ...form, agencyName: e.target.value })} />
          </Field>
          <Field label="Document number">
            <input value={form.documentNumber} onChange={(e) => setForm({ ...form, documentNumber: e.target.value })} />
          </Field>
          <label className="checkbox-row">
            <input type="checkbox" checked={form.includeContact} onChange={(e) => setForm({ ...form, includeContact: e.target.checked })} />
            Include contact
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={form.includeChangeReason} onChange={(e) => setForm({ ...form, includeChangeReason: e.target.checked })} />
            Include change reason
          </label>
          <button className="btn" type="submit">Preview profile</button>
        </form>
        <div className="toolbar">
          <button className="btn secondary" type="button" onClick={() => void onExport('CSV')}>Export CSV</button>
          <button className="btn secondary" type="button" onClick={() => void onExport('PRINT')}>Export PRINT</button>
        </div>
      </div>

      {profile && (
        <div className="panel">
          <h2>{profile.scopeLabel ?? profile.scope}</h2>
          <p>
            Period: {profile.fromDate ?? ''} to {profile.toDate ?? ''} · Agency: {profile.agencyName ?? '—'} ·
            Document: {profile.documentNumber ?? '—'} · Created by: {profile.createdBy ?? '—'}
          </p>
          <p>
            Apartments: {profile.apartmentCount} · Households: {profile.householdCount} · Member rows:{' '}
            {profile.memberRowCount} · Distinct residents: {profile.distinctResidentCount}
          </p>

          {profile.apartments.map((block) => (
            <div key={block.apartmentId ?? block.apartmentNumber} className="panel">
              <h3>
                Apartment {block.apartmentNumber ?? ''} ({block.code ?? '—'})
              </h3>
              <p>
                Area: {block.areaM2 ?? '—'} m² · Floor: {block.floor ?? '—'} · Type: {block.type ?? '—'} ·
                Status at end: {block.statusAtEnd ?? '—'}
              </p>
              {block.owners.length > 0 && (
                <>
                  <h4>Owners</h4>
                  <table className="table">
                    <thead>
                      <tr><th>Name</th><th>Type</th><th>Phone</th><th>Email</th><th>Start</th><th>End</th></tr>
                    </thead>
                    <tbody>
                      {block.owners.map((owner, i) => (
                        <tr key={i}>
                          <td>{owner.name}</td>
                          <td>{owner.ownerType ?? ''}</td>
                          <td>{owner.phoneNumber ?? '—'}</td>
                          <td>{owner.email ?? '—'}</td>
                          <td>{owner.startDate ?? ''}</td>
                          <td>{owner.endDate ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Full name</th><th>Birth year</th><th>Gender</th><th>Head</th>
                        <th>Status at end</th><th>Planned end</th><th>Departure</th><th>Changes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {household.members.map((member) => (
                        <tr key={member.residentId}>
                          <td>{member.fullName}</td>
                          <td>{member.birthYear ?? ''}</td>
                          <td>{member.gender ?? ''}</td>
                          <td>{member.head ? 'Yes' : 'No'}</td>
                          <td>{member.statusAtEnd ?? ''}</td>
                          <td>{member.plannedEndDate ?? member.currentTemporaryStart ?? ''}</td>
                          <td>{member.departureChange ? `${member.departureChange} (${member.departureDate ?? ''})` : ''}</td>
                          <td>
                            {(member.changes ?? []).map((change, i) => (
                              <div key={i}>
                                {change.changeType} ({change.startDate ?? ''} - {change.endDate ?? ''})
                                {form.includeChangeReason && change.reason ? ` · ${change.reason}` : ''}
                              </div>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          ))}

          <div className="pager">
            <Field label="Page size">
              <select value={pageSize} onChange={(e) => void onPageSizeChange(Number(e.target.value))}>
                {[5, 10, 20].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <button className="btn small secondary" type="button" disabled={page === 0} onClick={() => void onPageChange(page - 1)}>Previous</button>
            <span>Page {page + 1} · {profile.apartmentCount} apartments total</span>
            <button
              className="btn small secondary" type="button"
              disabled={(page + 1) * pageSize >= profile.apartmentCount}
              onClick={() => void onPageChange(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
