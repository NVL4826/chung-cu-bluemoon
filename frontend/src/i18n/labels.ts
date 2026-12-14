import type { Dictionary } from './dictionary';

/** Hàm dịch enum dùng chung cho các trang NV01 — một chỗ ánh xạ mã backend sang nhãn hiển thị. */

export function genderLabel(t: Dictionary, g: string | null | undefined): string {
  if (g === 'MALE') return t.common.male;
  if (g === 'FEMALE') return t.common.female;
  if (g === 'OTHER') return t.common.other;
  return g ?? '';
}

export function changeTypeLabel(t: Dictionary, v: string | null | undefined): string {
  const pc = t.pages.populationChanges;
  switch (v) {
    case 'MOVE_IN': return pc.typeMoveIn;
    case 'MOVE_OUT': return pc.typeMoveOut;
    case 'TEMPORARY_RESIDENCE': return pc.typeTemporaryResidence;
    case 'TEMPORARY_ABSENCE': return pc.typeTemporaryAbsence;
    case 'END_TEMPORARY_RESIDENCE': return pc.typeEndTemporaryResidence;
    case 'END_TEMPORARY_ABSENCE': return pc.typeEndTemporaryAbsence;
    case 'BIRTH': return pc.typeBirth;
    case 'DEATH': return pc.typeDeath;
    case 'CHANGE_INFO': return pc.typeChangeInfo;
    default: return v ?? '';
  }
}

export function relationshipLabel(t: Dictionary, v: string | null | undefined): string {
  const r = t.pages.residents;
  switch (v) {
    case 'OWNER': return r.relOwner;
    case 'SPOUSE': return r.relSpouse;
    case 'CHILD': return r.relChild;
    case 'PARENT': return r.relParent;
    case 'SIBLING': return r.relSibling;
    case 'GRANDPARENT': return r.relGrandparent;
    case 'GRANDCHILD': return r.relGrandchild;
    case 'RELATIVE': return r.relRelative;
    case 'OTHER': return t.common.other;
    default: return v ?? '';
  }
}

/** Vai trò trong hộ: backend trả "Chủ hộ"/"Thành viên" (VI) — ánh xạ cả mã lẫn chuỗi VI cũ. */
export function householdRoleLabel(t: Dictionary, role: string | null | undefined, isOwner?: boolean | null): string {
  const r = t.pages.residents;
  if (role) {
    if (role === 'Chủ hộ' || role === 'HEAD' || role === 'HEAD_OF_HOUSEHOLD' || role === 'OWNER') return r.roleHead;
    if (role === 'Thành viên' || role === 'MEMBER') return r.roleMember;
    return role;
  }
  if (isOwner === true) return r.roleHead;
  if (isOwner === false) return r.roleMember;
  return '';
}

export function residencyStatusLabel(t: Dictionary, v: string | null | undefined): string {
  const r = t.pages.residents;
  switch (v) {
    case 'PERMANENT': return r.permanent;
    case 'TEMPORARY_RESIDENCE': return r.temporaryResidence;
    case 'TEMPORARY_ABSENCE': return r.temporaryAbsence;
    case 'DECEASED': return r.deceased;
    case 'MOVED_OUT': return r.movedOut;
    case 'ENDED': return r.endedResidency;
    default: return v ?? '';
  }
}

/** Năm sinh hiển thị từ ngày sinh đầy đủ backend lưu (UC001/002/006 hiển thị năm sinh). */
export function birthYearOf(dateOfBirth: string | null | undefined): string {
  if (!dateOfBirth) return '';
  const year = dateOfBirth.slice(0, 4);
  return /^\d{4}$/.test(year) ? year : dateOfBirth;
}

export function isAdultAt(dateOfBirth: string | null | undefined, at = new Date()): boolean {
  const year = Number(birthYearOf(dateOfBirth));
  return Number.isInteger(year) && year > 0 && at.getFullYear() - year >= 18;
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Kỳ thu YYYY-MM -> MM/YYYY (hiển thị; giá trị gửi API giữ nguyên). */
export function formatPeriod(period: string | null | undefined): string {
  if (!period) return '';
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  return match ? `${match[2]}/${match[1]}` : period;
}

/** Ngày ISO -> dd/mm/yyyy (locale vi) hoặc giữ ISO (locale khác). */
export function formatDateDmy(value: string | null | undefined, locale?: string): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return locale === 'en' ? value.slice(0, 10) : `${match[3]}/${match[2]}/${match[1]}`;
}
