import { useCallback, useEffect, useMemo, useState } from 'react';
import { householdService, residentService, type HouseholdListParams } from '../services/household.service';
import { apartmentService } from '../services/apartment.service';
import { errorMessage } from '../services/api';
import type { Apartment, Gender, Household, HouseholdDetail, Resident, ResidentDetail } from '../types/domain';
import { GENDERS } from '../types/domain';
import AppSelect from '../components/AppSelect';
import AppDatePicker from '../components/AppDatePicker';
import Field from '../components/Field';
import ResourceTable from '../components/ResourceTable';
import ServerPager from '../components/ServerPager';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { birthYearOf, changeTypeLabel, genderLabel, householdRoleLabel, isAdultAt, residencyStatusLabel, todayIso } from '../i18n/labels';
import { Alert, Button, Card, Descriptions, Divider, Drawer, Flex, Input, Modal, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

type HeadSource = 'new' | 'existing';

interface EndState {
  household: Household;
  endDate: string;
  reason: string;
  step: 'form' | 'confirm';
  members: Resident[];
}

export default function HouseholdPage() {
  const { t } = useLocale();
  const H = t.pages.households;
  const householdStatusLabel = (status: string | null | undefined): string =>
    (status === 'ACTIVE' ? H.statusActive : status === 'ENDED' ? H.statusEnded : status ?? '');
  const [items, setItems] = useState<Household[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // UC005: lọc theo số căn (danh mục), tên chủ hộ, trạng thái hộ — mặc định chỉ hộ đang sinh sống.
  const [filters, setFilters] = useState({ apartmentNumber: '', headName: '', status: 'ACTIVE' });
  const [appliedFilters, setAppliedFilters] = useState<HouseholdListParams>({ status: 'ACTIVE' });
  const [sortState, setSortState] = useState<{ field: string; order: 'asc' | 'desc' } | null>(null);

  const [emptyApartments, setEmptyApartments] = useState<Apartment[]>([]);
  const [allApartments, setAllApartments] = useState<Apartment[]>([]);
  const [formerResidents, setFormerResidents] = useState<Resident[]>([]);
  const [formerKeyword, setFormerKeyword] = useState('');
  const [createForm, setCreateForm] = useState({
    apartmentId: 0, headSource: 'new' as HeadSource, headResidentId: 0,
    headFullName: '', headDateOfBirth: '', headGender: 'MALE' as Gender,
    headPhoneNumber: '', headEmail: '', contactPhoneNumber: '', contactEmail: '',
    moveInDate: todayIso(), moveInReason: '',
  });
  const [dupCandidates, setDupCandidates] = useState<Resident[]>([]);
  const [dupOpen, setDupOpen] = useState(false);

  const [contactEdit, setContactEdit] = useState<Household | null>(null);
  const [contactForm, setContactForm] = useState({ phoneNumber: '', email: '' });

  const [selected, setSelected] = useState<HouseholdDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPage, setDetailPage] = useState(0);
  const [detailSize, setDetailSize] = useState(20);
  const [householdMembers, setHouseholdMembers] = useState<Resident[]>([]);
  const [headChange, setHeadChange] = useState<{ household: Household; residentId: number } | null>(null);
  const [endForm, setEndForm] = useState<EndState | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [memberDetail, setMemberDetail] = useState<ResidentDetail | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const params: HouseholdListParams = {
        ...appliedFilters,
        ...(sortState ? { sort: `${sortState.field},${sortState.order}` } : {}),
      };
      const result = await householdService.list(page, pageSize, params);
      setItems(result.content);
      setTotal(result.totalElements);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [page, pageSize, appliedFilters, sortState]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // DC-22: tự truy vấn khi điều kiện đổi (debounce cho ô text), không bắt bấm thêm nút Tìm.
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setAppliedFilters({
        ...(filters.apartmentNumber ? { apartmentNumber: filters.apartmentNumber } : {}),
        ...(filters.headName.trim() ? { headName: filters.headName.trim() } : {}),
        status: filters.status,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    (async () => {
      try {
        const [apartments, all, former] = await Promise.all([
          apartmentService.listAll({ occupied: false }),
          apartmentService.listAll(),
          residentService.listAll({ scope: 'ENDED' }),
        ]);
        setEmptyApartments(Array.isArray(apartments) ? apartments : []);
        setAllApartments(Array.isArray(all) ? all : []);
        setFormerResidents(Array.isArray(former) ? former : []);
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, []);

  const selectedApartmentNumber = useMemo(() => {
    const found = [...emptyApartments, ...allApartments].find((a) => a.id === createForm.apartmentId);
    return found?.apartmentNumber ?? '';
  }, [emptyApartments, allApartments, createForm.apartmentId]);

  const selectedFormer = useMemo(
    () => formerResidents.find((r) => r.id === createForm.headResidentId) ?? null,
    [formerResidents, createForm.headResidentId],
  );

  const filteredFormer = useMemo(() => {
    const kw = formerKeyword.trim().toLowerCase();
    if (!kw) return formerResidents;
    return formerResidents.filter((r) => r.fullName.toLowerCase().includes(kw));
  }, [formerResidents, formerKeyword]);

  function formerEligible(r: Resident): boolean {
    // Đã chuyển đi (không còn cư trú) và đủ 18 tuổi; người đang cư trú bị khóa kèm căn hiện tại.
    const residing = r.residencyStatus != null && r.residencyStatus !== 'ENDED';
    return !residing && isAdultAt(r.dateOfBirth);
  }

  function fillFromApartmentOwner() {
    const apartment = emptyApartments.find((a) => a.id === createForm.apartmentId);
    const owner = apartment?.activeOwners?.find((o) => o.ownerType === 'INDIVIDUAL') ?? apartment?.activeOwners?.[0];
    if (!owner) return;
    setCreateForm((current) => ({
      ...current,
      headFullName: current.headFullName || owner.name,
      headPhoneNumber: current.headPhoneNumber || (owner.phoneNumber ?? ''),
      headEmail: current.headEmail || (owner.email ?? ''),
    }));
  }

  async function doCreate() {
    const created = await householdService.create({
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
    const headName = createForm.headSource === 'existing'
      ? (selectedFormer?.fullName ?? created.ownerName ?? '')
      : createForm.headFullName;
    setSuccess(H.createdSummary
      .replace('{apartment}', created.apartmentNumber ?? selectedApartmentNumber)
      .replace('{head}', headName));
    setFormOpen(false);
    await reload();
  }

  async function save(bypassDuplicateCheck = false) {
    setError(null);
    setSuccess(null);
    try {
      if (!bypassDuplicateCheck && createForm.headSource === 'new' && createForm.headFullName.trim()) {
        let candidates: Resident[] = [];
        try {
          candidates = await residentService.search(createForm.headFullName.trim());
        } catch {
          candidates = [];
        }
        const dup = (Array.isArray(candidates) ? candidates : []).filter((c) =>
          (birthYearOf(c.dateOfBirth) && birthYearOf(c.dateOfBirth) === birthYearOf(createForm.headDateOfBirth)
            && c.fullName.trim().toLowerCase() === createForm.headFullName.trim().toLowerCase())
          || (createForm.headPhoneNumber.trim() && c.phoneNumber === createForm.headPhoneNumber.trim()));
        if (dup.length > 0) {
          setDupCandidates(dup);
          setDupOpen(true);
          return;
        }
      }
      await doCreate();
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
      setSuccess(H.contactUpdated);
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
      setHouseholdMembers(Array.isArray(members) ? members : []);
      // Không tự chọn người đầu danh sách — người dùng tự chọn chủ hộ mới đủ điều kiện.
      setHeadChange({ household, residentId: 0 });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function headEligible(r: Resident): boolean {
    const residing = r.residencyStatus == null || r.residencyStatus !== 'ENDED';
    return residing && !r.isOwner && isAdultAt(r.dateOfBirth);
  }

  async function onChangeHead() {
    if (!headChange || headChange.residentId === 0) return;
    setError(null);
    setSuccess(null);
    try {
      await householdService.changeHead(headChange.household.id, {
        residentId: headChange.residentId,
        version: headChange.household.version,
      });
      setSuccess(H.headChanged);
      setHeadChange(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function openEndForm(household: Household) {
    setEndForm({ household, endDate: todayIso(), reason: '', step: 'form', members: [] });
    try {
      const members = await residentService.listByHousehold(household.id);
      setEndForm((current) => (current && current.household.id === household.id
        ? { ...current, members: Array.isArray(members) ? members : [] } : current));
    } catch {
      // Danh sách cư dân chỉ để xác nhận hậu quả; backend vẫn là nơi chặn nếu sai.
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
      setSuccess(H.endSummary.replace('{code}', endForm.household.householdCode).replace('{date}', endForm.endDate));
      setEndForm(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function loadDetail(id: number, nextPage = detailPage, nextSize = detailSize) {
    setError(null);
    try {
      setSelected(await householdService.getDetail(id, nextPage, nextSize));
      setDetailOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onSelect(row: Household) {
    setDetailPage(0);
    await loadDetail(row.id, 0, detailSize);
  }

  async function onViewMember(residentId: number) {
    setError(null);
    try {
      setMemberDetail(await residentService.getDetail(residentId, 0, 5));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function openCreate() {
    setCreateForm((current) => ({
      apartmentId: current.apartmentId, headSource: 'new' as HeadSource,
      headResidentId: current.headResidentId, headFullName: '', headDateOfBirth: '',
      headGender: 'MALE' as Gender, headPhoneNumber: '', headEmail: '',
      contactPhoneNumber: '', contactEmail: '', moveInDate: todayIso(), moveInReason: '',
    }));
    setFormerKeyword('');
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
  }

  const filtersDirty = filters.apartmentNumber !== '' || filters.headName.trim() !== '' || filters.status !== 'ACTIVE';
  const emptyText = total === 0
    ? (filters.apartmentNumber || filters.headName.trim() ? H.emptyNoMatch
      : filters.status !== 'ACTIVE' ? H.emptyStatus : H.emptyNone)
    : undefined;

  return (
    <div>
      <PageHeader
        title={t.menu.households}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {H.newHousehold}
          </Button>
        }
      />
      {error && !formOpen && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}

      <Drawer
        title={H.createTitle}
        placement="right"
        size={720}
        open={formOpen}
        onClose={closeForm}
        destroyOnHidden
        footer={
          <Flex justify="space-between">
            <Button onClick={closeForm} htmlType="button">{t.common.cancel}</Button>
            <Button type="primary" onClick={() => void save()}>{H.createTitle}</Button>
          </Flex>
        }
      >
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Divider>{t.common.household}</Divider>
          <Field label={t.common.apartment}>
            <AppSelect value={createForm.apartmentId || undefined} placeholder={H.selectApartment} onChange={(e) => setCreateForm({ ...createForm, apartmentId: Number(e.target.value), headFullName: '', headPhoneNumber: '', headEmail: '' })} required>
              {emptyApartments.map((a) => (
                <option key={a.id} value={a.id}>{a.apartmentNumber}{a.areaM2 ? ` (${a.areaM2} m²)` : ''}</option>
              ))}
            </AppSelect>
          </Field>
          <Divider>{H.headOfHousehold}</Divider>
          <Field label={H.headSource}>
            <AppSelect
              value={createForm.headSource}
              onChange={(e) => setCreateForm({ ...createForm, headSource: e.target.value as HeadSource })}
            >
              <option value="new">{H.newHeadProfile}</option>
              <option value="existing">{H.formerResidentProfile}</option>
            </AppSelect>
          </Field>
          {createForm.headSource === 'new' ? (
            <>
              <Field label={H.headFullName}>
                <Input value={createForm.headFullName} onChange={(e) => setCreateForm({ ...createForm, headFullName: e.target.value })} required />
              </Field>
              <Field label={H.headDateOfBirth}>
                <Input
                  type="number" min="1900" max={String(new Date().getFullYear())}
                  value={birthYearOf(createForm.headDateOfBirth)}
                  onChange={(e) => {
                    const y = e.target.value;
                    setCreateForm({ ...createForm, headDateOfBirth: /^\d{4}$/.test(y) ? `${y}-01-01` : y });
                  }}
                  required
                />
              </Field>
              <Field label={H.headGender}>
                <AppSelect value={createForm.headGender} onChange={(e) => setCreateForm({ ...createForm, headGender: e.target.value as Gender })}>
                  {GENDERS.map((g) => <option key={g} value={g}>{genderLabel(t, g)}</option>)}
                </AppSelect>
              </Field>
              <Field label={H.headPhone}>
                <Input value={createForm.headPhoneNumber} onChange={(e) => setCreateForm({ ...createForm, headPhoneNumber: e.target.value })} />
              </Field>
              <Field label={H.headEmail}>
                <Input value={createForm.headEmail} onChange={(e) => setCreateForm({ ...createForm, headEmail: e.target.value })} />
              </Field>
              <Button type="text" onClick={fillFromApartmentOwner} htmlType="button">{H.fillFromOwner}</Button>
            </>
          ) : (
            <>
              <Field label={H.formerSearch}>
                <Input value={formerKeyword} onChange={(e) => setFormerKeyword(e.target.value)} placeholder={H.formerSearch} />
              </Field>
              <Field label={H.formerResident}>
                <AppSelect value={createForm.headResidentId || undefined} placeholder={H.selectFormerResident} onChange={(e) => setCreateForm({ ...createForm, headResidentId: Number(e.target.value) })} required>
                  {filteredFormer.map((r) => (
                    <option key={r.id} value={r.id} disabled={!formerEligible(r)}>
                      {r.fullName}{r.apartmentNumber ? ` (${r.apartmentNumber})` : ''} · {birthYearOf(r.dateOfBirth)} · {residencyStatusLabel(t, r.residencyStatus)}
                      {r.isOwner ? H.currentHeadMark : ''}
                    </option>
                  ))}
                </AppSelect>
              </Field>
              {selectedFormer && (
                <Typography.Text type="secondary">
                  {selectedFormer.fullName} · {H.birthYear}: {birthYearOf(selectedFormer.dateOfBirth)} · {t.common.apartment}: {selectedFormer.apartmentNumber ?? '—'} · {H.residencyStatus}: {residencyStatusLabel(t, selectedFormer.residencyStatus)}
                </Typography.Text>
              )}
            </>
          )}
          <Divider>{H.moveIn}</Divider>
          <Field label={H.moveInDate} help={H.moveInHint}>
            <AppDatePicker value={createForm.moveInDate} onChange={(e) => setCreateForm({ ...createForm, moveInDate: e.target.value })} required />
          </Field>
          <Field label={H.moveInReason}>
            <Input value={createForm.moveInReason} onChange={(e) => setCreateForm({ ...createForm, moveInReason: e.target.value })} required />
          </Field>
          <Divider>{H.contact}</Divider>
          <Field label={H.contactPhone}>
            <Input value={createForm.contactPhoneNumber} onChange={(e) => setCreateForm({ ...createForm, contactPhoneNumber: e.target.value })} />
          </Field>
          <Field label={H.contactEmail}>
            <Input value={createForm.contactEmail} onChange={(e) => setCreateForm({ ...createForm, contactEmail: e.target.value })} />
          </Field>
        </div>
      </Drawer>

      <Modal
        open={dupOpen}
        title={H.duplicateTitle}
        onCancel={() => setDupOpen(false)}
        destroyOnHidden
        footer={null}
      >
        <Typography.Paragraph>{H.duplicateBody}</Typography.Paragraph>
        {dupCandidates.map((c) => (
          <Flex key={c.id} justify="space-between" align="center" style={{ marginBottom: 8 }}>
            <Typography.Text>{c.fullName} · {H.birthYear}: {birthYearOf(c.dateOfBirth)} · {t.common.apartment}: {c.apartmentNumber ?? '—'}</Typography.Text>
            <Button
              size="small" type="primary" htmlType="button"
              onClick={() => {
                setCreateForm((current) => ({ ...current, headSource: 'existing', headResidentId: c.id }));
                setDupOpen(false);
              }}
            >
              {H.useExistingProfile}
            </Button>
          </Flex>
        ))}
        <Flex justify="flex-end" style={{ marginTop: 12 }}>
          <Button htmlType="button" onClick={() => { setDupOpen(false); void save(true); }}>{H.keepNewProfile}</Button>
        </Flex>
      </Modal>

      {contactEdit && (
        <Modal
          open
          title={H.editContactTitle.replace('{code}', contactEdit.householdCode)}
          onCancel={() => setContactEdit(null)}
          footer={null}
          destroyOnHidden
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label={H.contactPhoneNumber}>
              <Input value={contactForm.phoneNumber} onChange={(e) => setContactForm({ ...contactForm, phoneNumber: e.target.value })} />
            </Field>
            <Field label={H.contactEmail}>
              <Input value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
            </Field>
            <Flex gap={8}>
              <Button type="primary" onClick={() => void onSaveContact()}>{H.saveContact}</Button>
              <Button onClick={() => setContactEdit(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </div>
        </Modal>
      )}

      {headChange && (
        <Modal
          open
          title={H.changeHeadTitle.replace('{code}', headChange.household.householdCode)}
          onCancel={() => setHeadChange(null)}
          footer={null}
          destroyOnHidden
        >
          {householdMembers.filter((r) => headEligible(r)).length === 0 && (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} title={H.noEligibleHead} />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label={H.newHeadResident}>
              <AppSelect value={headChange.residentId || undefined} placeholder={H.newHeadResident} onChange={(e) => setHeadChange({ ...headChange, residentId: Number(e.target.value) })} required>
                {householdMembers.map((r) => (
                  <option key={r.id} value={r.id} disabled={!headEligible(r)}>
                    {r.fullName} · {birthYearOf(r.dateOfBirth)} · {residencyStatusLabel(t, r.residencyStatus)}
                    {r.isOwner ? H.currentHeadMark : ''}
                  </option>
                ))}
              </AppSelect>
            </Field>
            <Flex gap={8}>
              <Button type="primary" disabled={headChange.residentId === 0} onClick={() => void onChangeHead()}>{H.confirmChangeHead}</Button>
              <Button onClick={() => setHeadChange(null)} htmlType="button">{t.common.cancel}</Button>
            </Flex>
          </div>
        </Modal>
      )}

      {endForm && (
        <Modal
          open
          title={endForm.step === 'form'
            ? H.endTitle.replace('{code}', endForm.household.householdCode)
            : H.endConfirmTitle}
          onCancel={() => setEndForm(null)}
          footer={null}
          destroyOnHidden
        >
          {error && <Alert type="error" showIcon style={{ marginBottom: 12 }} title={error} />}
          {endForm.step === 'form' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Field label={H.endDate} help={H.moveInHint}>
                <AppDatePicker value={endForm.endDate} onChange={(e) => setEndForm({ ...endForm, endDate: e.target.value })} required />
              </Field>
              <Field label={H.endReason}>
                <Input
                  maxLength={500} value={endForm.reason}
                  onChange={(e) => setEndForm({ ...endForm, reason: e.target.value })} required
                />
              </Field>
              <Flex gap={8}>
                <Button danger type="primary" disabled={!endForm.reason.trim()} onClick={() => setEndForm({ ...endForm, step: 'confirm' })}>{H.endConfirmTitle}</Button>
                <Button onClick={() => setEndForm(null)} htmlType="button">{t.common.cancel}</Button>
              </Flex>
            </div>
          ) : (
            <div>
              <Typography.Paragraph>{H.endConfirmBody}</Typography.Paragraph>
              <Descriptions column={1} size="small" bordered style={{ marginBottom: 12 }}>
                <Descriptions.Item label={t.common.code}>{endForm.household.householdCode}</Descriptions.Item>
                <Descriptions.Item label={t.common.apartment}>{endForm.household.apartmentNumber}</Descriptions.Item>
                <Descriptions.Item label={H.endDate}>{endForm.endDate}</Descriptions.Item>
                <Descriptions.Item label={H.endReason}>{endForm.reason}</Descriptions.Item>
              </Descriptions>
              {endForm.members.length > 0 ? (
                <ul style={{ marginTop: 0 }}>
                  {endForm.members.map((m) => <li key={m.id}>{m.fullName}</li>)}
                </ul>
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              )}
              <Flex gap={8} style={{ marginTop: 12 }}>
                <Button danger type="primary" onClick={() => void onEndHousehold()}>{H.confirmEnd}</Button>
                <Button onClick={() => setEndForm({ ...endForm, step: 'form' })} htmlType="button">{H.endBackToForm}</Button>
              </Flex>
            </div>
          )}
        </Modal>
      )}

      <Card style={{ marginBottom: 18 }}>
        <Flex gap={10} align="flex-end" wrap="wrap">
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{t.common.apartment}</Typography.Text>
            <AppSelect aria-label={t.common.apartment} value={filters.apartmentNumber || undefined} placeholder={t.common.apartment} onChange={(e) => setFilters({ ...filters, apartmentNumber: e.target.value })}>
              {allApartments.map((a) => <option key={a.id} value={a.apartmentNumber}>{a.apartmentNumber}</option>)}
            </AppSelect>
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{H.headNameFilter}</Typography.Text>
            <Input aria-label={H.headNameFilter} placeholder={H.headNameFilter} value={filters.headName} onChange={(e) => setFilters({ ...filters, headName: e.target.value })} />
          </div>
          <div style={{ minWidth: 180 }}>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{H.statusFilter}</Typography.Text>
            <AppSelect aria-label={H.statusFilter} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="ACTIVE">{H.statusResiding}</option>
              <option value="ENDED">{H.statusEndedOpt}</option>
              <option value="ALL">{H.statusAll}</option>
            </AppSelect>
          </div>
          <Button
            onClick={() => {
              setFilters({ apartmentNumber: '', headName: '', status: 'ACTIVE' });
              setAppliedFilters({ status: 'ACTIVE' });
              setPage(0);
            }}
            disabled={!filtersDirty}
            htmlType="button"
          >
            {t.common.clear}
          </Button>
        </Flex>
      </Card>
      <Card style={{ marginBottom: 18 }}>
        <ResourceTable
          pagination={false}
          emptyText={emptyText}
          sortField={sortState?.field ?? null}
          sortOrder={sortState?.order ?? null}
          onSortChange={(field, order) => {
            setPage(0);
            setSortState(field && order ? { field, order } : null);
          }}
          columns={[
            { key: 'householdCode', label: t.common.code, sortable: true },
            { key: 'apartmentNumber', label: t.common.apartment, sortable: true },
            { key: 'headName', label: H.owner, sortable: true, render: (r) => r.headName ?? r.ownerName ?? '' },
            { key: 'phoneNumber', label: t.common.phone, render: (r) => r.phoneNumber ?? '' },
            { key: 'residentCount', label: t.common.residents, render: (r) => (r.status === 'ENDED' ? '' : (r.residentCount ?? '')) },
            { key: 'endedDate', label: H.endedDate, sortable: true, render: (r) => r.endedDate ?? '' },
            { key: 'status', label: t.common.status, sortable: true, render: (r) => householdStatusLabel(r.status) },
          ]}
          rows={items}
          extraActions={(row) => (
            <>
              {row.status !== 'ENDED' && (
                <Button
                  onClick={() => {
                    setContactEdit(row);
                    setContactForm({ phoneNumber: row.phoneNumber ?? '', email: row.contactEmail ?? '' });
                  }}
                  htmlType="button"
                  size="small"
                >
                  {t.common.edit}
                </Button>
              )}
              <Button onClick={() => void onSelect(row)} htmlType="button" size="small">{H.details}</Button>
              {row.status !== 'ENDED' && (
                <>
                  <Button
                    onClick={() => void openHeadChange(row)}
                    htmlType="button"
                    size="small"
                    type="primary"
                  >
                    {H.changeHead}
                  </Button>
                  <Button
                    onClick={() => void openEndForm(row)}
                    htmlType="button"
                    size="small"
                    danger
                  >
                    {H.endHousehold}
                  </Button>
                </>
              )}
            </>
          )}
        />
        <ServerPager
          page={page}
          pageSize={pageSize}
          total={total}
          onChange={(nextPage, nextSize) => { setPage(nextPage); setPageSize(nextSize); }}
        />
      </Card>

      <Drawer
        title={selected ? H.detailTitle.replace('{code}', selected.householdCode) : ''}
        placement="right"
        size={800}
        open={detailOpen && selected !== null}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
      >
        {selected && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t.common.apartment}>{selected.apartmentNumber}</Descriptions.Item>
              <Descriptions.Item label={t.common.status}>{householdStatusLabel(selected.status) || '—'}</Descriptions.Item>
              <Descriptions.Item label={H.endedDate}>{selected.endedDate ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={H.head}>
                {selected.headName ?? '—'}{selected.headIsCurrent ? H.currentHead : H.lastHead}
              </Descriptions.Item>
              <Descriptions.Item label={H.contactPhoneColon.replace(':', '')}>{selected.contactPhoneNumber ?? '—'}</Descriptions.Item>
              <Descriptions.Item label={H.contactEmailColon.replace(':', '')}>{selected.contactEmail ?? '—'}</Descriptions.Item>
            </Descriptions>
            <ResourceTable
              pagination={false}
              columns={[
                { key: 'memberName', label: H.member, render: (r) => r.resident.fullName },
                { key: 'birthYear', label: H.birthYear, render: (r) => birthYearOf(r.resident.dateOfBirth) },
                { key: 'gender', label: H.gender, render: (r) => genderLabel(t, r.resident.gender) },
                { key: 'phoneNumber', label: t.common.phone, render: (r) => r.resident.phoneNumber ?? '' },
                { key: 'email', label: t.common.email, render: (r) => r.resident.email ?? '' },
                { key: 'role', label: H.role, render: (r) => householdRoleLabel(t, r.resident.householdRole, r.resident.isOwner) },
                {
                  key: 'residencyStatus', label: H.residencyStatus,
                  render: (r) => `${residencyStatusLabel(t, r.resident.residencyStatus)}${r.resident.expectedEndDate ? ` · ${H.expectedEnd}: ${r.resident.expectedEndDate}` : ''}`,
                },
                {
                  key: 'change', label: H.changeTypeCol,
                  render: (r) => {
                    const change = selected.status === 'ENDED' ? r.leaveChange : r.latestChangeInHousehold;
                    if (!change) return '';
                    return `${changeTypeLabel(t, change.changeType)} (${change.startDate})${change.createdBy ? ` · ${H.recordedBy}: ${change.createdBy}` : ''}${change.reason ? ` · ${change.reason}` : ''}${change.expectedEndDate ? ` · ${H.expectedEnd}: ${change.expectedEndDate}` : ''}`;
                  },
                },
              ]}
              rows={selected.members.content}
              extraActions={(r) => (
                <Button onClick={() => void onViewMember(r.resident.id)} htmlType="button" size="small">{t.common.view}</Button>
              )}
            />
            <ServerPager
              page={detailPage}
              pageSize={detailSize}
              total={selected.members.totalElements}
              onChange={(nextPage, nextSize) => {
                setDetailPage(nextPage);
                setDetailSize(nextSize);
                void loadDetail(selected.id, nextPage, nextSize);
              }}
            />
          </>
        )}
      </Drawer>

      <Drawer
        title={memberDetail ? `${t.common.view} — ${memberDetail.resident.fullName}` : ''}
        placement="right"
        size={560}
        open={memberDetail !== null}
        onClose={() => setMemberDetail(null)}
        destroyOnHidden
      >
        {memberDetail && (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t.common.name}>{memberDetail.resident.fullName}</Descriptions.Item>
            <Descriptions.Item label={H.birthYear}>{birthYearOf(memberDetail.resident.dateOfBirth)}</Descriptions.Item>
            <Descriptions.Item label={H.gender}>{genderLabel(t, memberDetail.resident.gender)}</Descriptions.Item>
            <Descriptions.Item label={t.common.phone}>{memberDetail.resident.phoneNumber ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={t.common.email}>{memberDetail.resident.email ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={H.residencyStatus}>{residencyStatusLabel(t, memberDetail.resident.residencyStatus) || '—'}</Descriptions.Item>
            <Descriptions.Item label={t.common.apartment}>{memberDetail.apartmentNumber ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={H.head}>{memberDetail.headName ?? '—'}</Descriptions.Item>
            <Descriptions.Item label={H.role}>{householdRoleLabel(t, memberDetail.householdRole, memberDetail.resident.isOwner) || '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </div>
  );
}
