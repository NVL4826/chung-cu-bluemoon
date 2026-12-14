import { useCallback, useEffect, useState } from 'react';
import { householdService, residentService } from '../services/household.service';
import { apartmentService } from '../services/apartment.service';
import { errorMessage } from '../services/api';
import type { Apartment, Gender, Household, HouseholdDetail, Resident } from '../types/domain';
import { GENDERS } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { Alert, Button, Card, Divider, Drawer, Flex, Input, Typography, Modal, Form } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
type HeadSource = 'new' | 'existing';

export default function HouseholdPage() {
  const { t } = useLocale();
  const genderLabel = (g: string): string => (g === 'MALE' ? t.common.male : g === 'FEMALE' ? t.common.female : g);
  const householdStatusLabel = (s: string | null | undefined): string =>
    (s === 'ACTIVE' ? t.pages.households.statusActive : s === 'ENDED' ? t.pages.households.statusEnded : s ?? '');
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
  const [formOpen, setFormOpen] = useState(false);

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

  async function save() {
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
      setSuccess(t.pages.households.created);
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSaveContact() {
    if (!contactEdit) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.updateContact(contactEdit.id, {
        phoneNumber: contactForm.phoneNumber ? contactForm.phoneNumber : undefined,
        email: contactForm.email ? contactForm.email : undefined,
        version: contactEdit.version,
      });
      setSuccess(t.pages.households.contactUpdated);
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

  async function onChangeHead() {
    if (!headChange) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.changeHead(headChange.household.id, {
        residentId: headChange.residentId,
        version: headChange.household.version,
      });
      setSuccess(t.pages.households.headChanged);
      setHeadChange(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onEndHousehold() {
    if (!endForm) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.end(endForm.household.id, {
        endDate: endForm.endDate ? endForm.endDate : undefined,
        reason: endForm.reason,
        version: endForm.household.version,
      });
      setSuccess(t.pages.households.ended);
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

  function openCreate() {
    setCreateForm((current) => ({
      householdCode: '', apartmentId: current.apartmentId, headSource: 'new' as HeadSource,
      headResidentId: current.headResidentId, headFullName: '', headDateOfBirth: '',
      headGender: 'MALE' as Gender, headPhoneNumber: '', headEmail: '',
      contactPhoneNumber: '', contactEmail: '', moveInDate: '', moveInReason: '',
    }));
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
  }

  return (
    <div>
      <PageHeader
        title={t.menu.households}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {t.pages.households.newHousehold}
          </Button>
        }
      />
      {error && !formOpen && <Alert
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

      <Drawer
        title={t.pages.households.createTitle}
        placement="right"
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType='button'>{t.common.cancel}</Button>
            <Button type='primary' onClick={() => void save()}>{t.pages.households.createTitle}</Button>
          </Flex>
        }
      >
        {error && <Alert
          type='error'
          showIcon
          style={{
            marginBottom: 14
          }}
          title={error}></Alert>}
        <Form layout="vertical" onFinish={() => void save()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Divider>{t.common.household}</Divider>
          <Field label={t.pages.households.householdCodeLabel}>
            <Input value={createForm.householdCode} onChange={(e) => setCreateForm({ ...createForm, householdCode: e.target.value })} />
          </Field>
          <Field label={t.common.apartment}>
            <AppSelect value={createForm.apartmentId || undefined} placeholder={t.pages.households.selectApartment} onChange={(e) => setCreateForm({ ...createForm, apartmentId: Number(e.target.value) })} required>
              {emptyApartments.map((a) => (
                <option key={a.id} value={a.id}>{a.apartmentNumber}{a.areaM2 ? ` (${a.areaM2} m²)` : ''}</option>
              ))}
            </AppSelect>
          </Field>
          <Divider>{t.pages.households.headOfHousehold}</Divider>
          <Field label={t.pages.households.headSource}>
            <AppSelect
              value={createForm.headSource}
              onChange={(e) => setCreateForm({ ...createForm, headSource: e.target.value as HeadSource })}
            >
              <option value="new">{t.pages.households.newHeadProfile}</option>
              <option value="existing">{t.pages.households.formerResidentProfile}</option>
            </AppSelect>
          </Field>
          {createForm.headSource === 'new' ? (
            <>
              <Field label={t.pages.households.headFullName}>
                <Input value={createForm.headFullName} onChange={(e) => setCreateForm({ ...createForm, headFullName: e.target.value })} required />
              </Field>
              <Field label={t.pages.households.headDateOfBirth}>
                <AppDatePicker value={createForm.headDateOfBirth} onChange={(e) => setCreateForm({ ...createForm, headDateOfBirth: e.target.value })} required />
              </Field>
              <Field label={t.pages.households.headGender}>
                <AppSelect value={createForm.headGender} onChange={(e) => setCreateForm({ ...createForm, headGender: e.target.value as Gender })}>
                  {GENDERS.map((g) => <option key={g} value={g}>{genderLabel(g)}</option>)}
                </AppSelect>
              </Field>
              <Field label={t.pages.households.headPhone}>
                <Input value={createForm.headPhoneNumber} onChange={(e) => setCreateForm({ ...createForm, headPhoneNumber: e.target.value })} />
              </Field>
              <Field label={t.pages.households.headEmail}>
                <Input value={createForm.headEmail} onChange={(e) => setCreateForm({ ...createForm, headEmail: e.target.value })} />
              </Field>
            </>
          ) : (
            <Field label={t.pages.households.formerResident}>
              <AppSelect value={createForm.headResidentId || undefined} placeholder={t.pages.households.selectFormerResident} onChange={(e) => setCreateForm({ ...createForm, headResidentId: Number(e.target.value) })} required>
                {formerResidents.map((r) => (
                  <option key={r.id} value={r.id}>{r.fullName}{r.apartmentNumber ? ` (${r.apartmentNumber})` : ''}</option>
                ))}
              </AppSelect>
            </Field>
          )}
          <Divider>{t.pages.households.moveIn}</Divider>
          <Field label={t.pages.households.moveInDate}>
            <AppDatePicker value={createForm.moveInDate} onChange={(e) => setCreateForm({ ...createForm, moveInDate: e.target.value })} required />
          </Field>
          <Field label={t.pages.households.moveInReason}>
            <Input value={createForm.moveInReason} onChange={(e) => setCreateForm({ ...createForm, moveInReason: e.target.value })} required />
          </Field>
          <Divider>{t.pages.households.contact}</Divider>
          <Field label={t.pages.households.contactPhone}>
            <Input value={createForm.contactPhoneNumber} onChange={(e) => setCreateForm({ ...createForm, contactPhoneNumber: e.target.value })} />
          </Field>
          <Field label={t.pages.households.contactEmail}>
            <Input value={createForm.contactEmail} onChange={(e) => setCreateForm({ ...createForm, contactEmail: e.target.value })} />
          </Field>
        </Form>
      </Drawer>

      {contactEdit && (
        <Modal
          open
          title={t.pages.households.editContactTitle.replace('{code}', contactEdit.householdCode)}
          onCancel={() => setContactEdit(null)}
          footer={null}
          destroyOnHidden>

          <Form name="onSaveContact" layout="vertical" onFinish={() => void onSaveContact()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.pages.households.contactPhoneNumber}>
              <Input value={contactForm.phoneNumber} onChange={(e) => setContactForm({ ...contactForm, phoneNumber: e.target.value })} />
            </Field>
            <Field label={t.pages.households.contactEmail}>
              <Input value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
            </Field>
            <Button htmlType='submit' type='primary'>{t.pages.households.saveContact}</Button>
            <Button onClick={() => setContactEdit(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      {headChange && (
        <Modal
          open
          title={t.pages.households.changeHeadTitle.replace('{code}', headChange.household.householdCode)}
          onCancel={() => setHeadChange(null)}
          footer={null}
          destroyOnHidden>

          <Form name="onChangeHead" layout="vertical" onFinish={() => void onChangeHead()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.pages.households.newHeadResident}>
              <AppSelect value={headChange.residentId} onChange={(e) => setHeadChange({ ...headChange, residentId: Number(e.target.value) })} required>
                {householdMembers.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
              </AppSelect>
            </Field>
            <Button htmlType='submit' type='primary'>{t.pages.households.confirmChangeHead}</Button>
            <Button onClick={() => setHeadChange(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      {endForm && (
        <Modal
          open
          title={t.pages.households.endTitle.replace('{code}', endForm.household.householdCode)}
          onCancel={() => setEndForm(null)}
          footer={null}
          destroyOnHidden>

          <Form name="onEndHousehold" layout="vertical" onFinish={() => void onEndHousehold()} style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}>
            <Field label={t.pages.households.endDate}>
              <AppDatePicker value={endForm.endDate} onChange={(e) => setEndForm({ ...endForm, endDate: e.target.value })} />
            </Field>
            <Field label={t.pages.households.endReason}>
              <Input
                maxLength={500} value={endForm.reason}
                onChange={(e) => setEndForm({ ...endForm, reason: e.target.value })} required
              />
            </Field>
            <Button htmlType='submit' danger>{t.pages.households.confirmEnd}</Button>
            <Button onClick={() => setEndForm(null)} htmlType='button'>{t.common.cancel}</Button>
          </Form>
        </Modal>
      )}

      <Card style={{
        marginBottom: 18
      }}>
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap'
        }}>
          <Input aria-label={t.pages.households.searchKeyword} placeholder={t.pages.households.searchKeyword} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
          <Button onClick={() => { setAppliedKeyword(keyword); setPage(0); }} htmlType='button' type='primary'>{t.common.search}</Button>
          {appliedKeyword && (
            <Button
              onClick={() => { setKeyword(''); setAppliedKeyword(''); }}
              htmlType='button'>{t.common.clear}</Button>
          )}
        </div>
      </Card>
      <Card style={{
        marginBottom: 18
      }}>
        <ResourceTable
          pagination={false}
          columns={[
            { key: 'householdCode', label: t.common.code },
            { key: 'apartmentNumber', label: t.common.apartment },
            { key: 'areaM2', label: t.pages.households.areaM2 },
            { key: 'ownerName', label: t.pages.households.owner },
            { key: 'phoneNumber', label: t.common.phone },
            { key: 'residentCount', label: t.common.residents },
            { key: 'status', label: t.common.status, render: (r) => householdStatusLabel(r.status) },
          ]}
          rows={items}
          onDelete={onDelete}
          extraActions={(row) => (
            <>
              <Button
                onClick={() => {
                  setContactEdit(row);
                  setContactForm({ phoneNumber: row.phoneNumber ?? '', email: row.contactEmail ?? '' });
                }} htmlType='button'
                size='small'
              >
                {t.common.edit}
              </Button>
              <Button onClick={() => void onSelect(row)} htmlType='button' size='small'>{t.pages.households.details}</Button>
              <Button
                onClick={() => void openHeadChange(row)}
                htmlType='button'
                size='small'
                type='primary'>{t.pages.households.changeHead}</Button>
              <Button
                onClick={() => setEndForm({ household: row, endDate: '', reason: '' })}
                htmlType='button'
                size='small'
                danger>
                {t.pages.households.endHousehold}
              </Button>
            </>
          )}
        />
        <div style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          marginTop: 12,
          fontSize: 14
        }}>
          <Button disabled={page === 0} onClick={() => setPage(page - 1)} htmlType='button' size='small'>{t.common.previous}</Button>
          <span>{t.pages.households.pageOf.replace('{page}', String(page + 1)).replace('{total}', String(total))}</span>
          <Button disabled={(page + 1) * 20 >= total} onClick={() => setPage(page + 1)} htmlType='button' size='small'>{t.common.next}</Button>
        </div>
      </Card>

      {selected && (
        <Card style={{
          marginBottom: 18
        }}>
          <Typography.Title
            level={2}
            style={{
              marginTop: 0
            }}>{t.pages.households.detailTitle.replace('{code}', selected.householdCode)}</Typography.Title>
          <p>
            {t.common.apartment}: {selected.apartmentNumber} · {t.common.status}: {householdStatusLabel(selected.status) || '—'} · {t.pages.households.endedDate}:{' '}
            {selected.endedDate ?? '—'} · {t.pages.households.head}: {selected.headName ?? '—'}
            {selected.headIsCurrent ? t.pages.households.currentHead : t.pages.households.lastHead} · {t.pages.households.contactPhoneColon}{' '}
            {selected.contactPhoneNumber ?? '—'} · {t.pages.households.contactEmailColon} {selected.contactEmail ?? '—'}
          </p>
          <ResourceTable
          pagination={false}
            columns={[
              { key: 'memberName', label: t.pages.households.member, render: (r) => r.resident.fullName },
              { key: 'memberRelationship', label: t.pages.households.relationship, render: (r) => r.resident.relationshipWithOwner },
              { key: 'memberOwner', label: t.pages.households.owner, render: (r) => (r.resident.isOwner ? t.common.yes : t.common.no) },
              {
                key: 'latestChangeInHousehold', label: t.pages.households.latestChange,
                render: (r) => (r.latestChangeInHousehold ? `${r.latestChangeInHousehold.changeType} (${r.latestChangeInHousehold.startDate})` : ''),
              },
              {
                key: 'leaveChange', label: t.pages.households.leaveChange,
                render: (r) => (r.leaveChange ? `${r.leaveChange.changeType} (${r.leaveChange.startDate})` : ''),
              },
            ]}
            rows={selected.members.content}
          />
        </Card>
      )}
    </div>
  );
}
