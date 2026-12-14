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

const DIGITS_VI = ['', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

/** Đọc một nhóm ba chữ số (0-999), `full` = nhóm có trăm bắt buộc đọc "không trăm" khi trăm=0. */
function readGroup(group: number, full: boolean): string {
  const hundreds = Math.floor(group / 100);
  const tens = Math.floor((group % 100) / 10);
  const ones = group % 10;
  const parts: string[] = [];
  if (hundreds > 0) {
    parts.push(`${DIGITS_VI[hundreds]} trăm`);
  } else if (full && (tens > 0 || ones > 0)) {
    parts.push('không trăm');
  }
  if (tens === 0) {
    if (ones > 0 && (hundreds > 0 || full)) parts.push('linh');
  } else if (tens === 1) {
    parts.push('mười');
  } else {
    parts.push(`${DIGITS_VI[tens]} mươi`);
  }
  if (ones > 0) {
    if (ones === 1 && tens > 1) parts.push('mốt');
    else if (ones === 5 && tens >= 1) parts.push('lăm');
    else parts.push(DIGITS_VI[ones]);
  }
  return parts.join(' ');
}

/** Đọc số tiền VND thành chữ tiếng Việt, ví dụ 1234567 -> "Một triệu hai trăm ba mươi bốn nghìn năm trăm sáu mươi bảy đồng". */
export function amountInWordsVnd(amount: number): string {
  const value = Math.round(Math.abs(amount));
  if (value === 0) return 'Không đồng';
  const scales = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
  const groups: number[] = [];
  let rest = value;
  while (rest > 0) {
    groups.push(rest % 1000);
    rest = Math.floor(rest / 1000);
  }
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const group = groups[i];
    if (group === 0) continue;
    const full = i < groups.length - 1;
    const text = readGroup(group, full);
    parts.push(scales[i] ? `${text} ${scales[i]}` : text);
  }
  const sentence = parts.join(' ');
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)} đồng`;
}

/** Kỳ YYYY-MM hiển thị cho người đọc: VI "12/2026", EN "12/2026" giữ dạng số để nhất quán trang. */
export function formatMonthLabel(period: string): string {
  return formatPeriod(period);
}

/** Tiền VND theo locale hiện tại (NV07-15): vi-VN "1.000.000 ₫", en-US "1,000,000 ₫"; thiếu -> "—". */
export function formatMoneyVnd(value: number | null | undefined, locale?: string): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${Math.round(value).toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')} ₫`;
}

/** Phần trăm một chữ số thập phân theo locale (DASH-03): vi dùng dấu phẩy, giữ ",0"/".0". */
export function formatPercent(value: number | null | undefined, locale?: string): string {
  if (value == null || Number.isNaN(value)) return '—';
  const fixed = value.toFixed(1);
  return locale === 'en' ? `${fixed}%` : `${fixed.replace('.', ',')}%`;
}
