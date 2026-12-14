import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { householdService, residentService } from '../services/household.service';
import { apartmentService } from '../services/apartment.service';
import { errorMessage } from '../services/api';
import type { Apartment, Gender, Household, HouseholdDetail, Resident } from '../types/domain';
import { GENDERS } from '../types/domain';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';

type HeadSource = 'new' | 'existing';

export default function HouseholdPage() {
  const [items, setItems] = useState<Household[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [emptyApartments, setEmptyApartments] = useState<Apartment[]>([]);
  const [formerResidents, setFormerResidents] = useState<Resident[]>([]);
  const [createForm, setCreateForm] = useState({
    householdCode: '', apartmentId: 0, headSource: 'new' as HeadSource, headResidentId: 0,
    headFullName: '', headDateOfBirth: '', headGender: 'MALE' as Gender,
    headPhoneNumber: '', headEmail: '', contactPhoneNumber: '', contactEmail: '',
    moveInDate: '', moveInReason: '',
  });

  const [contactEdit, setContactEdit] = useState<Household | null>(null);
  const [contactForm, setContactForm] = useState({ phoneNumber: '', email: '' });

  const [selected, setSelected] = useState<HouseholdDetail | null>(null);
  const [householdMembers, setHouseholdMembers] = useState<Resident[]>([]);
  const [headChange, setHeadChange] = useState<{ household: Household; residentId: number } | null>(null);
  const [endForm, setEndForm] = useState<{ household: Household; endDate: string; reason: string } | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      if (appliedKeyword.trim()) {
        const results = await householdService.search(appliedKeyword.trim());
        setItems(results);
        setTotal(results.length);
      } else {
        const result = await householdService.list(page, 20);
        setItems(result.content);
        setTotal(result.totalElements);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, appliedKeyword]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    (async () => {
      try {
        const [apartments, former] = await Promise.all([
          apartmentService.listAll({ occupied: false }),
          residentService.listAll({ scope: 'ENDED' }),
        ]);
        setEmptyApartments(apartments);
        setFormerResidents(former);
        setCreateForm((current) => ({
          ...current,
          apartmentId: current.apartmentId || apartments[0]?.id || 0,
          headResidentId: current.headResidentId || former[0]?.id || 0,
        }));
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await householdService.create({
        householdCode: createForm.householdCode.trim() ? createForm.householdCode : undefined,
        apartmentId: createForm.apartmentId,
        ...(createForm.headSource === 'existing'
          ? { headResidentId: createForm.headResidentId }
          : {
              headFullName: createForm.headFullName,
              headDateOfBirth: createForm.headDateOfBirth,
              headGender: createForm.headGender,
              headPhoneNumber: createForm.headPhoneNumber ? createForm.headPhoneNumber : undefined,
              headEmail: createForm.headEmail ? createForm.headEmail : undefined,
            }),
        contactPhoneNumber: createForm.contactPhoneNumber ? createForm.contactPhoneNumber : undefined,
        contactEmail: createForm.contactEmail ? createForm.contactEmail : undefined,
        moveInDate: createForm.moveInDate ? createForm.moveInDate : undefined,
        moveInReason: createForm.moveInReason ? createForm.moveInReason : undefined,
      });
      setSuccess('Household created.');
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSaveContact(event: FormEvent) {
    event.preventDefault();
    if (!contactEdit) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.updateContact(contactEdit.id, {
        phoneNumber: contactForm.phoneNumber ? contactForm.phoneNumber : undefined,
        email: contactForm.email ? contactForm.email : undefined,
        version: contactEdit.version,
      });
      setSuccess('Household contact updated.');
      setContactEdit(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function openHeadChange(household: Household) {
    setError(null);
    try {
      const members = await residentService.listByHousehold(household.id);
      setHouseholdMembers(members);
      setHeadChange({ household, residentId: members[0]?.id ?? 0 });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onChangeHead(event: FormEvent) {
    event.preventDefault();
    if (!headChange) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.changeHead(headChange.household.id, {
        residentId: headChange.residentId,
        version: headChange.household.version,
      });
      setSuccess('Head of household changed.');
      setHeadChange(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onEndHousehold(event: FormEvent) {
    event.preventDefault();
    if (!endForm) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.end(endForm.household.id, {
        endDate: endForm.endDate ? endForm.endDate : undefined,
        reason: endForm.reason,
        version: endForm.household.version,
      });
      setSuccess('Household ended.');
      setEndForm(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDelete(row: Household) {
    if (!window.confirm(`Delete household ${row.householdCode}?`)) return;
    try {
      await householdService.remove(row.id);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSelect(row: Household) {
    setError(null);
    try {
      setSelected(await householdService.getDetail(row.id, 0, 20));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="page-title">Households</h1>
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="panel">
        <h2>Create household</h2>
        <form className="form-grid" onSubmit={onCreate}>
          <Field label="Household code (blank = auto)">
            <input value={createForm.householdCode} onChange={(e) => setCreateForm({ ...createForm, householdCode: e.target.value })} />
          </Field>
          <Field label="Apartment">
            <select value={createForm.apartmentId} onChange={(e) => setCreateForm({ ...createForm, apartmentId: Number(e.target.value) })} required>
              {emptyApartments.map((a) => (
                <option key={a.id} value={a.id}>{a.apartmentNumber}{a.areaM2 ? ` (${a.areaM2} m²)` : ''}</option>
              ))}
            </select>
          </Field>
          <Field label="Head source">
            <select
              value={createForm.headSource}
              onChange={(e) => setCreateForm({ ...createForm, headSource: e.target.value as HeadSource })}
            >
              <option value="new">New head profile</option>
              <option value="existing">Former resident profile</option>
            </select>
          </Field>
          {createForm.headSource === 'new' ? (
            <>
              <Field label="Head full name">
                <input value={createForm.headFullName} onChange={(e) => setCreateForm({ ...createForm, headFullName: e.target.value })} required />
              </Field>
              <Field label="Head date of birth">
                <input type="date" value={createForm.headDateOfBirth} onChange={(e) => setCreateForm({ ...createForm, headDateOfBirth: e.target.value })} required />
              </Field>
              <Field label="Head gender">
                <select value={createForm.headGender} onChange={(e) => setCreateForm({ ...createForm, headGender: e.target.value as Gender })}>
                  {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </Field>
              <Field label="Head phone">
                <input value={createForm.headPhoneNumber} onChange={(e) => setCreateForm({ ...createForm, headPhoneNumber: e.target.value })} />
              </Field>
              <Field label="Head email">
                <input value={createForm.headEmail} onChange={(e) => setCreateForm({ ...createForm, headEmail: e.target.value })} />
              </Field>
            </>
          ) : (
            <Field label="Former resident">
              <select value={createForm.headResidentId} onChange={(e) => setCreateForm({ ...createForm, headResidentId: Number(e.target.value) })} required>
                {formerResidents.map((r) => (
                  <option key={r.id} value={r.id}>{r.fullName}{r.apartmentNumber ? ` (${r.apartmentNumber})` : ''}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Move-in date">
            <input type="date" value={createForm.moveInDate} onChange={(e) => setCreateForm({ ...createForm, moveInDate: e.target.value })} required />
          </Field>
          <Field label="Move-in reason">
            <input value={createForm.moveInReason} onChange={(e) => setCreateForm({ ...createForm, moveInReason: e.target.value })} required />
          </Field>
          <Field label="Contact phone">
            <input value={createForm.contactPhoneNumber} onChange={(e) => setCreateForm({ ...createForm, contactPhoneNumber: e.target.value })} />
          </Field>
          <Field label="Contact email">
            <input value={createForm.contactEmail} onChange={(e) => setCreateForm({ ...createForm, contactEmail: e.target.value })} />
          </Field>
          <button className="btn" type="submit">Create household</button>
        </form>
      </div>

      {contactEdit && (
        <div className="panel">
          <h2>Edit household contact — {contactEdit.householdCode}</h2>
          <form className="form-grid" onSubmit={onSaveContact}>
            <Field label="Contact phone number">
              <input value={contactForm.phoneNumber} onChange={(e) => setContactForm({ ...contactForm, phoneNumber: e.target.value })} />
            </Field>
            <Field label="Contact email">
              <input value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
            </Field>
            <button className="btn" type="submit">Save contact</button>
            <button className="btn secondary" type="button" onClick={() => setContactEdit(null)}>Cancel</button>
          </form>
        </div>
      )}

      {headChange && (
        <div className="panel">
          <h2>Change head of household — {headChange.household.householdCode}</h2>
          <form className="form-grid" onSubmit={onChangeHead}>
            <Field label="New head resident">
              <select value={headChange.residentId} onChange={(e) => setHeadChange({ ...headChange, residentId: Number(e.target.value) })} required>
                {householdMembers.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
              </select>
            </Field>
            <button className="btn" type="submit">Confirm change head</button>
            <button className="btn secondary" type="button" onClick={() => setHeadChange(null)}>Cancel</button>
          </form>
        </div>
      )}

      {endForm && (
        <div className="panel">
          <h2>End household — {endForm.household.householdCode}</h2>
          <form className="form-grid" onSubmit={onEndHousehold}>
            <Field label="End date">
              <input type="date" value={endForm.endDate} onChange={(e) => setEndForm({ ...endForm, endDate: e.target.value })} />
            </Field>
            <Field label="End reason">
              <input
                maxLength={500} value={endForm.reason}
                onChange={(e) => setEndForm({ ...endForm, reason: e.target.value })} required
              />
            </Field>
            <button className="btn danger" type="submit">Confirm end household</button>
            <button className="btn secondary" type="button" onClick={() => setEndForm(null)}>Cancel</button>
          </form>
        </div>
      )}

      <div className="panel">
        <div className="toolbar">
          <input placeholder="Search keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <button className="btn" type="button" onClick={() => { setAppliedKeyword(keyword); setPage(0); }}>Search</button>
          {appliedKeyword && (
            <button className="btn secondary" type="button" onClick={() => { setKeyword(''); setAppliedKeyword(''); }}>Clear</button>
          )}
        </div>
        <ResourceTable
          columns={[
            { key: 'householdCode', label: 'Code' },
            { key: 'apartmentNumber', label: 'Apartment' },
            { key: 'areaM2', label: 'Area m²' },
            { key: 'ownerName', label: 'Owner' },
            { key: 'phoneNumber', label: 'Phone' },
            { key: 'residentCount', label: 'Residents' },
            { key: 'status', label: 'Status', render: (r) => r.status ?? '' },
          ]}
          rows={items}
          onDelete={onDelete}
          extraActions={(row) => (
            <>
              <button
                type="button" className="btn small secondary"
                onClick={() => {
                  setContactEdit(row);
                  setContactForm({ phoneNumber: row.phoneNumber ?? '', email: row.contactEmail ?? '' });
                }}
              >
                Edit
              </button>
              <button type="button" className="btn small secondary" onClick={() => void onSelect(row)}>Details</button>
              <button type="button" className="btn small" onClick={() => void openHeadChange(row)}>Change head</button>
              <button
                type="button" className="btn small danger"
                onClick={() => setEndForm({ household: row, endDate: '', reason: '' })}
              >
                End household
              </button>
            </>
          )}
        />
        <div className="pager">
          <button className="btn small secondary" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} · {total} total</span>
          <button className="btn small secondary" type="button" disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>

      {selected && (
        <div className="panel">
          <h2>Detail — {selected.householdCode}</h2>
          <p>
            Apartment: {selected.apartmentNumber} · Status: {selected.status ?? '—'} · Ended date:{' '}
            {selected.endedDate ?? '—'} · Head: {selected.headName ?? '—'}
            {selected.headIsCurrent ? ' (current head)' : ' (last head)'} · Contact phone:{' '}
            {selected.contactPhoneNumber ?? '—'} · Contact email: {selected.contactEmail ?? '—'}
          </p>
          <ResourceTable
            columns={[
              { key: 'memberName', label: 'Member', render: (r) => r.resident.fullName },
              { key: 'memberRelationship', label: 'Relationship', render: (r) => r.resident.relationshipWithOwner },
              { key: 'memberOwner', label: 'Owner', render: (r) => (r.resident.isOwner ? 'Yes' : 'No') },
              {
                key: 'latestChangeInHousehold', label: 'Latest change',
                render: (r) => (r.latestChangeInHousehold ? `${r.latestChangeInHousehold.changeType} (${r.latestChangeInHousehold.startDate})` : ''),
              },
              {
                key: 'leaveChange', label: 'Leave change',
                render: (r) => (r.leaveChange ? `${r.leaveChange.changeType} (${r.leaveChange.startDate})` : ''),
              },
            ]}
            rows={selected.members.content}
          />
        </div>
      )}
    </div>
  );
}
