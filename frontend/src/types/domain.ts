// Shared API types. Enum values match the backend vocabulary exactly.

export type UserRole = 'ADMIN' | 'USER' | 'ACCOUNTANT' | 'LEADER' | 'SUB_LEADER';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type RelationshipType =
  | 'OWNER' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'SIBLING' | 'GRANDPARENT' | 'GRANDCHILD' | 'RELATIVE' | 'OTHER';
export type ChangeType =
  | 'MOVE_IN' | 'MOVE_OUT' | 'TEMPORARY_RESIDENCE' | 'TEMPORARY_ABSENCE' | 'BIRTH' | 'DEATH' | 'CHANGE_INFO';
export type VehicleType = 'MOTORBIKE' | 'CAR';
export type FeeCalculationType = 'PER_AREA' | 'PER_VEHICLE' | 'COLLECTION_ON_BEHALF';
export type TicketType = 'MONTHLY' | 'DAILY';
export type UtilityType = 'ELECTRICITY' | 'WATER' | 'INTERNET';

export const ALL_ROLES: UserRole[] = ['ADMIN', 'USER', 'ACCOUNTANT', 'LEADER', 'SUB_LEADER'];
export const GENDERS: Gender[] = ['MALE', 'FEMALE', 'OTHER'];
export const RELATIONSHIPS: RelationshipType[] = [
  'OWNER', 'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'GRANDPARENT', 'GRANDCHILD', 'RELATIVE', 'OTHER',
];
export const CHANGE_TYPES: ChangeType[] = [
  'MOVE_IN', 'MOVE_OUT', 'TEMPORARY_RESIDENCE', 'TEMPORARY_ABSENCE', 'BIRTH', 'DEATH', 'CHANGE_INFO',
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

export interface AppUser {
  id: string;
  username: string;
  email: string;
  name: string;
  roles: UserRole[];
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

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
}

export interface HouseholdRequest {
  householdCode?: string;
  apartmentNumber: string;
  areaM2: number;
  address: string;
  ownerName: string;
  phoneNumber: string;
}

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
}

export interface ResidentRequest {
  householdId: number;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  idCardNumber?: string;
  relationshipWithOwner: RelationshipType;
  isOwner: boolean;
}

export interface FeeType {
  id: number;
  name: string;
  description: string | null;
  calculationType: FeeCalculationType;
  active: boolean;
  createdBy?: string;
  createdAt?: string;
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
}

export interface UtilityBill {
  id: number;
  householdId: number;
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

export interface Vehicle {
  id: number;
  householdId: number;
  licensePlate: string;
  type: VehicleType;
  registeredDate?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt?: string;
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
  createdBy?: string;
  createdAt?: string;
}

export interface Donation {
  id: number;
  householdId: number;
  householdCode?: string;
  apartmentNumber?: string;
  donationCampaignId: number;
  campaignName?: string;
  amount: number;
  donationDate?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface HistoryRecord {
  id: number;
  entityType: string;
  entityId: number;
  actionType: string;
  timestamp?: string;
}
