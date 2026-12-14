// Shared API types. Enum values match the backend vocabulary exactly.

/** Ba vai trò duy nhất: SUPER_ADMIN (root), ADMIN (BQT thường), USER (cư dân). */
export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'USER';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type RelationshipType =
  | 'OWNER' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'SIBLING' | 'GRANDPARENT' | 'GRANDCHILD' | 'RELATIVE' | 'OTHER';
export type ChangeType =
  | 'MOVE_IN' | 'MOVE_OUT' | 'TEMPORARY_RESIDENCE' | 'TEMPORARY_ABSENCE'
  | 'END_TEMPORARY_RESIDENCE' | 'END_TEMPORARY_ABSENCE' | 'BIRTH' | 'DEATH' | 'CHANGE_INFO';
export type VehicleType = 'MOTORBIKE' | 'CAR';
export type FeeCalculationType = 'PER_AREA' | 'PER_VEHICLE' | 'COLLECTION_ON_BEHALF';
export type TicketType = 'MONTHLY' | 'DAILY';
export type UtilityType = 'ELECTRICITY' | 'WATER' | 'INTERNET';

export const ALL_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'USER'];
export const GENDERS: Gender[] = ['MALE', 'FEMALE', 'OTHER'];
export const RELATIONSHIPS: RelationshipType[] = [
  'OWNER', 'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'GRANDPARENT', 'GRANDCHILD', 'RELATIVE', 'OTHER',
];
export const CHANGE_TYPES: ChangeType[] = [
  'MOVE_IN', 'MOVE_OUT', 'TEMPORARY_RESIDENCE', 'TEMPORARY_ABSENCE',
  'END_TEMPORARY_RESIDENCE', 'END_TEMPORARY_ABSENCE', 'BIRTH', 'DEATH',
];
export const VEHICLE_TYPES: VehicleType[] = ['MOTORBIKE', 'CAR'];
export const UTILITY_TYPES: UtilityType[] = ['ELECTRICITY', 'WATER', 'INTERNET'];

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface AuthResponse {
  message: string;
  token: string | null;
}

export type AccountStatus = 'PENDING_ACTIVATION' | 'ACTIVE' | 'LOCKED' | 'CANCELLED';
export type AccountSource = 'ADMIN_CREATED' | 'SELF_REGISTERED';

export const ACCOUNT_STATUSES: AccountStatus[] = ['PENDING_ACTIVATION', 'ACTIVE', 'LOCKED', 'CANCELLED'];
export const ACCOUNT_SOURCES: AccountSource[] = ['ADMIN_CREATED', 'SELF_REGISTERED'];

export interface AppUser {
  id: string;
  username: string;
  email: string;
  name: string;
  roles: UserRole[];
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
  status?: AccountStatus | string;
  source?: AccountSource | string;
  mustChangePassword?: boolean;
  phoneNumber?: string | null;
  residentId?: number | null;
  residentFullName?: string | null;
  apartmentNumber?: string | null;
  passwordInvalidated?: boolean | null;
  usernameReleased?: boolean | null;
  version?: number;
  lastActivatedAt?: string | null;
  lockKind?: string | null;
  declaredBirthYear?: number | null;
  declaredApartmentNumber?: string | null;
}

/** UC018: xem trước hồ sơ cư dân trước khi tạo tài khoản (kèm đủ/không đủ điều kiện). */
export interface ResidentAccountPreview {
  residentId: number;
  fullName: string;
  dateOfBirth?: string;
  gender?: Gender | string;
  householdId?: number | null;
  householdCode?: string | null;
  apartmentNumber?: string | null;
  residing: boolean;
  ageYears?: number | null;
  eligible: boolean;
  blockedReason?: string | null;
}

/** UC018: tài khoản cư dân vừa tạo kèm mật khẩu tạm bàn giao trực tiếp một lần. */
export interface ResidentAccountCreated {
  user: AppUser;
  temporaryPassword: string;
}

export type ComplaintStatus = 'NOT_RECEIVED' | 'RECEIVED' | 'PROCESSED';
export type ComplaintType = 'COMPLAINT' | 'SUGGESTION';

export const COMPLAINT_TYPES: ComplaintType[] = ['COMPLAINT', 'SUGGESTION'];
export const COMPLAINT_STATUSES: ComplaintStatus[] = ['NOT_RECEIVED', 'RECEIVED', 'PROCESSED'];

export interface Complaint {
  id: number;
  householdId?: number | null;
  householdLabel?: string | null;
  type: ComplaintType;
  title: string;
  content: string;
  status: ComplaintStatus;
  submittedAt?: string;
  submittedBy?: string;
  receivedAt?: string | null;
  receivedBy?: string | null;
  processedAt?: string | null;
  processedBy?: string | null;
  response?: string | null;
}

export type NotificationAudience = 'ALL' | 'HOUSEHOLD';

export const NOTIFICATION_AUDIENCES: NotificationAudience[] = ['ALL', 'HOUSEHOLD'];

export interface NotificationRecord {
  id: number;
  title: string;
  content: string;
  audience: NotificationAudience;
  householdId?: number | null;
  householdLabel?: string | null;
  feeBatchId?: number | null;
  feeBatchName?: string | null;
  active?: boolean;
  systemGenerated?: boolean;
  sourceEvent?: string | null;
  createdBy?: string;
  sentAt?: string;
  retractedAt?: string | null;
  retractedBy?: string | null;
}

/** UC057: một hộ trong đợt thu kèm phải nộp/đã nộp/còn nợ. */
export interface Nv07HouseholdRow {
  householdId: number;
  apartmentNumber?: string;
  headName?: string;
  requiredVnd: number;
  paidVnd: number;
  outstandingVnd: number;
  status: string;
}

export interface Nv07ItemRow {
  feeTypeId: number;
  feeTypeName?: string;
  requiredVnd: number;
  paidVnd: number;
  outstandingVnd: number;
  dueDate?: string | null;
  voided?: boolean;
  replaced?: boolean;
}

/** UC057: truy vấn theo hộ trong đợt (tổng cấp đợt + tổng danh sách hiển thị + chi tiết tuỳ chọn). */
export interface Nv07HouseholdQueryView {
  viewedAt: string;
  feeBatchId: number;
  feeBatchName?: string;
  batchRequiredVnd: number;
  batchPaidVnd: number;
  batchOutstandingVnd: number;
  listedRequiredVnd: number;
  listedPaidVnd: number;
  listedOutstandingVnd: number;
  rows: Nv07HouseholdRow[];
  detail?: {
    householdId: number;
    apartmentNumber?: string;
    headName?: string;
    requiredVnd: number;
    paidVnd: number;
    outstandingVnd: number;
    status: string;
    items: Nv07ItemRow[];
  } | null;
}

/** UC058: tổng theo loại khoản thu trong đợt. */
export interface Nv07TypeRow {
  feeTypeId: number;
  feeTypeName?: string;
  requiredVnd: number;
  paidVnd: number;
  outstandingVnd: number;
  householdsWithFee: number;
  householdsPaid: number;
}

export interface Nv07TypeSummaryView {
  viewedAt: string;
  feeBatchId: number;
  feeBatchName?: string;
  rows: Nv07TypeRow[];
  totalRequiredVnd: number;
  totalPaidVnd: number;
  totalOutstandingVnd: number;
}

/** UC059: đếm hộ đã/chưa nộp toàn bộ tại ngày chốt. */
export interface Nv07HouseholdCountView {
  viewedAt: string;
  feeBatchId: number;
  feeBatchName?: string;
  cutoffDate?: string | null;
  totalHouseholds: number;
  paidAll: number;
  unpaidAll: number;
  unpaidOverdue: number;
  unpaidNotOverdue: number;
}

/** UC062: danh sách hộ quá hạn tại ngày chốt kèm chi tiết từng khoản. */
export interface Nv07OverdueHousehold {
  householdId: number;
  apartmentNumber?: string;
  headName?: string;
  outstandingVnd: number;
  items: Nv07ItemRow[];
}

export interface Nv07OverdueView {
  viewedAt: string;
  feeBatchId: number;
  feeBatchName?: string;
  cutoffDate?: string | null;
  overdueOnly: boolean;
  householdFilter?: number | null;
  feeTypeFilter?: number | null;
  totalOutstandingVnd: number;
  householdCount: number;
  households: Nv07OverdueHousehold[];
}

/** UC060 bước 2: một đợt đóng góp để chọn thống kê. */
export interface Nv07DonationCampaignOption {
  campaignId: number;
  campaignName: string;
  donationTypeName?: string;
  startDate?: string;
  endDate?: string | null;
  displayStatus?: string;
  closedByTime?: boolean;
}

export interface Nv07DonationLine {
  donationId: number;
  householdId: number;
  apartmentNumber?: string;
  headName?: string;
  amountVnd: number;
  donationDate?: string;
  recordedAt?: string | null;
}

/** UC060: thống kê một đợt đóng góp (dòng kèm recordedAt khi đã nộp thực tế). */
export interface Nv07DonationStatsView {
  viewedAt: string;
  campaignId: number;
  campaignName?: string;
  campaignStatus?: string;
  donationTypeName?: string;
  startDate?: string;
  endDate?: string | null;
  targetAmount?: number | null;
  donatedTotalVnd: number;
  donatingHouseholds: number;
  registeredUnpaidHouseholds: number;
  achievement?: string;
  lines: Nv07DonationLine[];
}

/** UC061: tổng quan phương tiện đang gửi theo loại. */
export interface Nv07ParkingStatsView {
  viewedAt: string;
  totalVehicles: number;
  byType: Array<{ type: string; count: number }>;
  householdsWithVehicles: number;
  message?: string | null;
}

export interface Nv07ParkingHouseholdRow {
  householdId: number;
  apartmentNumber?: string;
  headName?: string;
  motorbikeCount: number;
  carCount: number;
  totalCount: number;
}

/** UC061 đào xuống: hộ có phương tiện đang gửi (lọc tuỳ chọn theo loại xe). */
export interface Nv07ParkingHouseholdsView {
  viewedAt: string;
  vehicleType?: string | null;
  message?: string | null;
  households: Nv07ParkingHouseholdRow[];
}

export type HouseholdStatus = 'ACTIVE' | 'ENDED';

export interface Household {
  id: number;
  householdCode: string;
  apartmentNumber: string;
  areaM2: number;
  address: string;
  ownerName: string;
  phoneNumber: string;
  registrationDate?: string;
  residentCount?: number;
  createdAt?: string;
  members?: Resident[];
  donations?: Donation[];
  feeCollections?: FeeCollection[];
  populationChanges?: PopulationChange[];
  status?: HouseholdStatus;
  endedDate?: string | null;
  contactEmail?: string | null;
  headName?: string | null;
  version?: number;
}

/** UC007: tạo hộ từ căn hộ trống đã chọn kèm chủ hộ mới/hồ sơ có sẵn; trường legacy giữ optional. */
export interface HouseholdRequest {
  householdCode?: string;
  apartmentNumber?: string;
  areaM2?: number;
  address?: string;
  ownerName?: string;
  phoneNumber?: string;
  apartmentId?: number;
  headResidentId?: number;
  headFullName?: string;
  headDateOfBirth?: string;
  headGender?: Gender;
  headPhoneNumber?: string;
  headEmail?: string;
  contactPhoneNumber?: string;
  contactEmail?: string;
  moveInDate?: string;
  moveInReason?: string;
}

export interface HouseholdMemberView {
  resident: Resident;
  latestChangeInHousehold?: PopulationChange | null;
  leaveChange?: PopulationChange | null;
}

/** UC006: chi tiết hộ với nhân khẩu phân trang. */
export interface HouseholdDetail {
  id: number;
  householdCode: string;
  apartmentNumber: string;
  status?: HouseholdStatus;
  endedDate?: string | null;
  headName?: string | null;
  headIsCurrent?: boolean;
  contactPhoneNumber?: string | null;
  contactEmail?: string | null;
  members: Page<HouseholdMemberView>;
}

export type ResidencyStatus = 'PERMANENT' | 'TEMPORARY_RESIDENCE' | 'TEMPORARY_ABSENCE' | 'ENDED';

export interface Resident {
  id: number;
  householdId: number;
  householdCode?: string;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  idCardNumber?: string;
  relationshipWithOwner: RelationshipType;
  isOwner: boolean;
  createdAt?: string;
  phoneNumber?: string | null;
  email?: string | null;
  residencyStatus?: ResidencyStatus;
  expectedEndDate?: string | null;
  apartmentNumber?: string | null;
  householdRole?: string | null;
  version?: number;
}

export interface ResidentRequest {
  householdId: number;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  idCardNumber?: string;
  relationshipWithOwner: RelationshipType;
  isOwner: boolean;
  phoneNumber?: string;
  email?: string;
  version?: number;
}

/** UC002: chi tiết cư dân kèm khối hộ cư trú và lịch sử biến động phân trang. */
export interface ResidentDetail {
  resident: Resident;
  householdId?: number | null;
  householdCode?: string | null;
  apartmentNumber?: string | null;
  householdStatus?: HouseholdStatus | null;
  householdIsCurrent?: boolean;
  headName?: string | null;
  householdRole?: string | null;
  history: Page<PopulationChange>;
}

export type OwnerType = 'INDIVIDUAL' | 'ORGANIZATION';

export const OWNER_TYPES: OwnerType[] = ['INDIVIDUAL', 'ORGANIZATION'];

export interface Ownership {
  id: number;
  apartmentId?: number;
  ownerType: OwnerType;
  name: string;
  phoneNumber?: string | null;
  email?: string | null;
  startDate: string;
  endDate?: string | null;
  endReason?: string | null;
  createdBy?: string;
  createdAt?: string;
  effectiveEndDate?: string | null;
  version?: number;
  reason?: string | null;
}

export interface Apartment {
  id: number;
  code?: string;
  apartmentNumber: string;
  floor?: number | null;
  type?: string | null;
  areaM2: number;
  occupied?: boolean;
  activeOwners?: Ownership[];
  ownershipHistory?: Ownership[];
  createdAt?: string;
  currentHouseholdId?: number | null;
  currentHeadName?: string | null;
  currentHouseholdPhoneNumber?: string | null;
  currentHouseholdContactEmail?: string | null;
  version?: number;
}

/** UC011: chi tiết căn hộ với lịch sử sở hữu phân trang và khối hộ đang sinh sống. */
export interface ApartmentDetail {
  id: number;
  code?: string;
  apartmentNumber: string;
  floor?: number | null;
  type?: string | null;
  areaM2: number;
  occupied: boolean;
  activeOwners: Ownership[];
  ownershipHistory: Page<Ownership>;
  createdAt?: string;
  currentHouseholdId?: number | null;
  currentHeadName?: string | null;
  currentHouseholdPhoneNumber?: string | null;
  currentHouseholdContactEmail?: string | null;
}

export interface FeeType {
  id: number;
  name: string;
  description: string | null;
  calculationType: FeeCalculationType;
  active: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
}

export interface FeeCollection {
  id: number;
  householdId: number;
  householdCode?: string;
  apartmentNumber?: string;
  feeTypeId: number;
  feeTypeName?: string;
  yearMonth: string;
  amount: number;
  isPaid: boolean;
  paidDate?: string;
  paidBy?: string;
  collectedBy?: string;
  createdBy?: string;
  createdAt?: string;
  feeBatchId?: number;
  voided?: boolean;
  replaced?: boolean;
  dueDate?: string | null;
  snapshotApartmentNumber?: string;
  snapshotHeadName?: string;
  basisDescription?: string | null;
  feeBatchName?: string | null;
}

export type FeeBatchStatus = 'DRAFT' | 'ISSUED' | 'CLOSED' | 'DRAFT_CANCELLED';

export interface OnBehalfAmount {
  householdId: number;
  householdCode?: string;
  amountVnd: number;
}

export interface FeeTypeDetail {
  feeType: FeeType;
  batches: {
    id: number;
    period?: string | null;
    status?: string | null;
    dueDate?: string | null;
    createdAt?: string | null;
  }[];
}

export interface FeeBatchHouseholdBrief {
  householdId: number;
  snapshotApartmentNumber?: string | null;
  snapshotHeadName?: string | null;
  itemCount: number;
  totalDueVnd: number;
}

export interface FeeBatchHouseholdCollectionsView {
  feeBatchId: number;
  feeBatchName?: string | null;
  householdId: number;
  snapshotApartmentNumber?: string | null;
  snapshotHeadName?: string | null;
  items: FeeCollection[];
  totalDueInBatchVnd: number;
}

export interface FeeBatchType {
  id?: number;
  feeTypeId: number;
  feeTypeName?: string;
  calculationType?: FeeCalculationType;
  unitPriceVnd?: number | null;
  motorbikePriceVnd?: number | null;
  carPriceVnd?: number | null;
  onBehalfAmounts?: OnBehalfAmount[];
}

export interface FeeBatch {
  id: number;
  name: string;
  description?: string | null;
  period?: string;
  dueDate?: string | null;
  status: FeeBatchStatus;
  types?: FeeBatchType[];
  replacesBatchId?: number | null;
  replacedByBatchId?: number | null;
  totalAmount?: number | null;
  paidAmount?: number | null;
  unpaidAmount?: number | null;
  householdCount?: number;
  issuedAt?: string | null;
  closedAt?: string | null;
  createdAt?: string;
  totalsAvailable?: boolean;
  replacesBatchName?: string | null;
  replacedByBatchName?: string | null;
  version?: number;
}

/** UC033: một dòng khoản sẽ sinh khi phát hành đợt (kèm căn cứ tính). */
export interface FeeBatchPreviewRow {
  householdId: number;
  householdCode?: string;
  apartmentNumber?: string;
  feeTypeId: number;
  feeTypeName?: string;
  amountVnd: number;
  basis?: string;
}

/** UC033: hộ/loại không sinh Khoản thu kèm lý do. */
export interface FeeBatchSkippedRow {
  householdId: number;
  householdCode?: string;
  apartmentNumber?: string;
  feeTypeId: number;
  feeTypeName?: string;
  reason?: string;
}

export interface FeeBatchPreview {
  feeBatchId: number;
  rows: FeeBatchPreviewRow[];
  conflicts: string[];
  totalAmountVnd: number;
  householdCount: number;
  skipped: FeeBatchSkippedRow[];
}

export type InvoiceStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';

export type InvoiceCandidateCapability = 'NO_INVOICE' | 'ONLY_CANCELLED' | 'HAS_ACTIVE_INVOICE';

export interface InvoiceHouseholdOverview {
  unpaidNotInvoicedItems: FeeCollection[];
  householdDonations: HouseholdDonationView[];
}

export interface InvoiceCandidate {
  householdId: number;
  snapshotApartmentNumber?: string;
  snapshotHeadName?: string;
  capability: InvoiceCandidateCapability | string;
  canCreate: boolean;
  activeInvoiceId?: number | null;
  activeInvoiceCode?: string | null;
  totalDueVnd: number;
  activeItemCount: number;
}

export type PaymentMethod = 'CASH' | 'QR';
export type PaymentRecordStatus = 'EFFECTIVE' | 'CANCELLED';

export interface PaymentRecord {
  id: number;
  invoiceId?: number | null;
  donationId?: number | null;
  method: PaymentMethod;
  amountVnd: number;
  status: PaymentRecordStatus;
  gatewayTxCode?: string | null;
  feeCollectionIds?: number[];
  cancelReason?: string | null;
  refundTxCode?: string | null;
  recordedBy?: string | null;
  recordedAt?: string | null;
}

export type QrTransactionStatus =
  | 'PENDING' | 'APPLIED' | 'FAILED' | 'EXPIRED' | 'NEEDS_PROCESSING' | 'NEEDS_REFUND' | 'REFUNDED';

export interface QrTransaction {
  id: number;
  invoiceId?: number | null;
  donationId?: number | null;
  amountVnd: number;
  status: QrTransactionStatus;
  expiresAt: string;
  gatewayTxCode?: string | null;
  paymentRecordId?: number | null;
  createdAt?: string;
  qrPayload?: string | null;
}

/** UC040 chi tiết: một Khoản đóng góp của hộ kèm giao dịch QR gần nhất. */
export interface HouseholdDonationView {
  donationId: number;
  campaignId: number;
  campaignName?: string;
  amountVnd: number;
  registrationStatus: string;
  donationDate?: string | null;
  recordedAt?: string | null;
  latestQrStatus?: QrTransactionStatus | null;
  latestQrGatewayTxCode?: string | null;
  latestQrAmountVnd?: number | null;
  latestQrCreatedAt?: string | null;
  latestQrExpiresAt?: string | null;
}

/** UC040 chi tiết (chỉ BQT): một ghi nhận nộp đóng góp đã huỷ của hộ. */
export interface CancelledDonationPaymentView {
  paymentId: number;
  donationId: number;
  campaignName?: string;
  amountVnd: number;
  cancelReason?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  recordedBy?: string | null;
  recordedAt?: string | null;
}

export interface Invoice {
  id: number;
  code: string;
  feeBatchId: number;
  householdId: number;
  householdCode?: string;
  status: InvoiceStatus;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  items: FeeCollection[];
  payments: PaymentRecord[];
  cancelledReason?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  createdAt?: string;
  unpaidNotInvoicedItems: FeeCollection[];
  householdDonations: HouseholdDonationView[];
  cancelledDonationPayments: CancelledDonationPaymentView[];
  version?: number;
}

/** UC045: tình trạng tổng hợp cấp hộ trong đợt (chưa nộp gì/đã nộp một phần/đã nộp hết). */
export type HouseholdAggregateStatus = 'NOT_PAID' | 'PARTIALLY_PAID' | 'PAID';

/** UC045: cột trạng thái hoá đơn của hộ trong đợt. */
export type HouseholdInvoiceStatus = 'NOT_CREATED' | 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';

export interface HouseholdPaymentStatusRow {
  householdId: number;
  apartmentNumber: string;
  headName: string;
  requiredVnd: number;
  paidVnd: number;
  outstandingVnd: number;
  status: HouseholdAggregateStatus;
  invoiceStatus: HouseholdInvoiceStatus;
}

export interface HouseholdPaymentStatusView {
  viewedAt: string;
  feeBatchId: number;
  feeBatchName: string;
  rows: HouseholdPaymentStatusRow[];
}

export interface LatestEffectivePayment {
  paymentId: number;
  method: 'CASH' | 'QR';
  recordedAt: string;
  recordedBy?: string | null;
  gatewayTxCode?: string | null;
}

export interface UnfinishedQrTransaction {
  qrTransactionId: number;
  gatewayTxCode?: string | null;
  createdAt: string;
  expiresAt: string;
  amountVnd: number;
  status: 'PENDING' | 'FAILED' | 'EXPIRED' | 'NEEDS_PROCESSING' | 'NEEDS_REFUND';
}

export interface HouseholdPaymentItem {
  feeCollectionId: number;
  feeTypeId: number;
  feeTypeName: string;
  requiredVnd: number;
  dueDate?: string | null;
  status: 'PAID' | 'UNPAID' | 'REPLACED';
  latestEffectivePayment?: LatestEffectivePayment | null;
  unfinishedQrTransactions: UnfinishedQrTransaction[];
}

export interface CancelledPaymentHistory {
  amountVnd?: number;
  paymentId: number;
  feeCollectionId: number;
  feeTypeName: string;
  method: 'CASH' | 'QR';
  recordedAt?: string | null;
  cancelReason?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
}

export interface HouseholdPaymentDetail {
  feeBatchId: number;
  feeBatchName: string;
  householdId: number;
  apartmentNumber: string;
  headName: string;
  requiredVnd: number;
  paidVnd: number;
  outstandingVnd: number;
  status: HouseholdAggregateStatus;
  invoiceStatus: HouseholdInvoiceStatus;
  items: HouseholdPaymentItem[];
  unfinishedQrTransactions: UnfinishedQrTransaction[];
  cancelledPayments: CancelledPaymentHistory[];
}

/** UC004/UC014: một dòng giá trị thống kê kèm số lượng và tỷ lệ % (trống khi tổng bằng 0). */
export interface Nv01StatsRow {
  value: string;
  count: number;
  percentage: number | null;
}

export type ResidentStatsCriterion = 'AGE' | 'GENDER' | 'RESIDENCY_STATUS';
export type ResidentStatsScope = 'RESIDING' | 'ENDED' | 'ALL';

export interface ResidentStatsView {
  criterion: ResidentStatsCriterion;
  scope: ResidentStatsScope;
  viewedAt: string;
  total: number;
  rows: Nv01StatsRow[];
}

export type ApartmentStatsCriterion = 'STATUS' | 'FLOOR' | 'TYPE' | 'AREA';

export interface ApartmentStatsView {
  criterion: ApartmentStatsCriterion;
  viewedAt: string;
  total: number;
  empty: boolean;
  rows: Nv01StatsRow[];
}

export interface UtilityBill {
  id: number;
  householdId: number;
  householdCode?: string;
  apartmentNumber?: string;
  monthYear: string;
  type: UtilityType;
  amount: number;
  isPaid: boolean;
  paidDate?: string;
  paidBy?: string;
  collectedBy?: string;
  createdBy?: string;
  createdAt?: string;
}

export type VehicleStatus = 'PENDING_VERIFICATION' | 'SENDING' | 'STOPPED' | 'CANCELLED';

export interface Vehicle {
  id: number;
  householdId: number;
  licensePlate: string;
  type: VehicleType;
  registeredDate?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt?: string;
  status?: VehicleStatus | string;
  statusReason?: string;
  parkingSlotId?: number;
  parkingSlotCode?: string;
  apartmentNumber?: string;
  householdHeadName?: string;
  householdEnded?: boolean;
  statusChangedAt?: string;
  hasFeeItems?: boolean;
  version?: number;
}

export interface ParkingSlot {
  id: number;
  code: string;
  area?: string;
  description?: string;
  stopped?: boolean;
  occupied?: boolean;
  currentVehicleId?: number;
  occupancyStatus?: string;
  currentVehiclePlate?: string;
  everAssigned?: boolean;
}

export interface VehicleFee {
  id: number;
  vehicleId: number;
  monthYear?: string;
  amount: number;
  isPaid: boolean;
  paidDate?: string;
  ticketType?: string;
  validFrom?: string;
  validTo?: string;
  day?: string;
  createdAt?: string;
}

export interface VehicleFeeConfig {
  id: number;
  vehicleType: VehicleType;
  ticketType: TicketType;
  price: number;
}

export interface PopulationChange {
  id: number;
  residentId: number;
  residentName?: string;
  householdId: number;
  householdCode?: string;
  changeType: ChangeType;
  startDate: string;
  endDate?: string;
  reason?: string;
  destinationAddress?: string;
  sourceAddress?: string;
  isApproved: boolean;
  createdAt?: string;
  apartmentNumber?: string | null;
  createdBy?: string | null;
  expectedEndDate?: string | null;
}

/** UC015: hồ sơ cư trú xem trước — khối lồng nhau căn hộ/hộ/thành viên. */
export interface ResidencyProfile {
  scope: string;
  scopeLabel?: string;
  fromDate?: string;
  toDate?: string;
  createdAt?: string;
  createdBy?: string;
  agencyName?: string | null;
  documentNumber?: string | null;
  apartmentCount: number;
  householdCount: number;
  memberRowCount: number;
  distinctResidentCount: number;
  apartments: ResidencyApartmentBlock[];
}

export interface ResidencyOwnerRow {
  ownerType?: string;
  name?: string;
  phoneNumber?: string | null;
  email?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  endReason?: string | null;
  createdBy?: string | null;
  effectiveAtEnd?: boolean;
}

export interface ResidencyChangeRow {
  changeType?: string;
  startDate?: string | null;
  endDate?: string | null;
  reason?: string | null;
  createdBy?: string | null;
}

export interface ResidencyMemberRow {
  residentId?: number;
  fullName?: string;
  birthYear?: number | null;
  gender?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  joinedAt?: string | null;
  head?: boolean;
  statusAtEnd?: string | null;
  plannedEndDate?: string | null;
  departureChange?: string | null;
  departureDate?: string | null;
  changes?: ResidencyChangeRow[];
  currentTemporaryStart?: string | null;
}

export interface ResidencyHouseholdBlock {
  householdId?: number;
  apartmentNumber?: string | null;
  statusAtEnd?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  headName?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  members: ResidencyMemberRow[];
}

export interface ResidencyApartmentBlock {
  apartmentId?: number;
  code?: string | null;
  apartmentNumber?: string | null;
  areaM2?: number | null;
  floor?: number | null;
  type?: string | null;
  statusAtEnd?: string | null;
  owners: ResidencyOwnerRow[];
  households: ResidencyHouseholdBlock[];
}

export interface DonationType {
  id: number;
  name: string;
  description?: string | null;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
}

export interface DonationCampaign {
  id: number;
  name: string;
  description: string;
  startDate: string;
  endDate?: string;
  targetAmount?: number;
  totalDonated?: number;
  remainingAmount?: number;
  totalDonors?: number;
  isActive?: boolean;
  status?: string;
  donationTypeId?: number;
  donationTypeName?: string;
  closedByTime?: boolean;
  displayStatus?: string;
  version?: number;
  createdBy?: string;
  createdAt?: string;
}

export type DonationRegistrationStatus = 'REGISTERED' | 'PAID' | 'CANCELLED';

export interface Donation {
  id: number;
  householdId: number;
  householdCode?: string;
  apartmentNumber?: string;
  donationCampaignId: number;
  campaignName?: string;
  amount: number;
  donationDate?: string;
  registrationStatus?: DonationRegistrationStatus;
  version?: number;
  createdBy?: string;
  createdAt?: string;
  paymentRecordId?: number | null;
}

export interface HistoryRecord {
  id: number;
  entityType: string;
  entityId: string;
  actionType: string;
  timestamp?: string;
  performedBy?: string | null;
  details?: string | null;
}

export type DonationRegistrationViewStatus =
  | 'NOT_REGISTERED' | 'REGISTERED' | 'PAID' | 'CANCELLED';

/** UC043 kênh cư dân: bốn trạng thái đăng ký của hộ trong một đợt đóng góp. */
export interface DonationRegistrationView {
  campaignId: number;
  campaignName?: string;
  householdId: number;
  status: DonationRegistrationViewStatus;
  donationId?: number | null;
  amount?: number | null;
}
