import api, { unwrap } from './api';
import type { Page, ParkingSlot, TicketType, Vehicle, VehicleFee, VehicleFeeConfig, VehicleType } from '../types/domain';

export interface VehicleRequest {
  householdId: number;
  licensePlate: string;
  type: VehicleType;
  registeredDate?: string;
  // UC047: vị trí gửi tùy chọn (kênh BQT đăng ký trực tiếp).
  parkingSlotId?: number | null;
  // UC047/UC048: xác nhận tiếp tục sau cảnh báo biển từng thuộc xe đã ngừng/đã huỷ.
  confirmPlateHistory?: boolean;
  version?: number;
}

export interface ParkingSlotRequest {
  code: string;
  area?: string;
  description?: string;
}

export interface VehicleBySlotView {
  slot: ParkingSlot;
  vehicle: Vehicle | null;
}

export const parkingSlotService = {
  list: (params?: { code?: string; free?: boolean }) =>
    unwrap<ParkingSlot[]>(api.get('/parking-slots', { params })),
  listFree: () => unwrap<ParkingSlot[]>(api.get('/parking-slots', { params: { free: true } })),
  getById: (id: number) => unwrap<ParkingSlot>(api.get(`/parking-slots/${id}`)),
  create: (data: ParkingSlotRequest) => unwrap<ParkingSlot>(api.post('/parking-slots', data)),
  update: (id: number, data: ParkingSlotRequest) =>
    unwrap<ParkingSlot>(api.put(`/parking-slots/${id}`, data)),
  stopUsing: (id: number) => unwrap<ParkingSlot>(api.post(`/parking-slots/${id}/stop-using`)),
  vehicleBySlot: (id: number) =>
    unwrap<VehicleBySlotView>(api.get(`/parking-slots/${id}/vehicle`)),
};

export interface VehicleFeeRequest {
  vehicleId: number;
  monthYear?: string;
  ticketType: string;
  day?: string;
}

export interface VehicleFeeConfigRequest {
  vehicleType: VehicleType;
  ticketType: TicketType;
  price: number;
}

export const vehicleService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<Vehicle>>(api.get('/vehicles', { params: { page, size } })),
  listAll: async (): Promise<Vehicle[]> => {
    const page = await unwrap<Page<Vehicle>>(api.get('/vehicles', { params: { page: 0, size: 200 } }));
    return page.content;
  },
  // UC046 kênh cư dân: chỉ phương tiện của hộ mình suy từ tài khoản.
  searchMine: (params?: { status?: string; type?: string; plate?: string }) =>
    unwrap<Vehicle[]>(api.get('/vehicles/my-search', { params })),
  /** UC046 kênh BQT: lọc theo trạng thái/loại/biển/số căn/chủ hộ. */
  search: (params?: { status?: string; type?: string; plate?: string; apartmentNumber?: string; headName?: string }) =>
    unwrap<Vehicle[]>(api.get('/vehicles/search', { params })),
  getById: (id: number) => unwrap<Vehicle>(api.get(`/vehicles/${id}`)),
  create: (data: VehicleRequest) => unwrap<Vehicle>(api.post('/vehicles', data)),
  update: (id: number, data: VehicleRequest) => unwrap<Vehicle>(api.put(`/vehicles/${id}`, data)),
  verify: (id: number, data: { approved: boolean; reason?: string }) =>
    unwrap<Vehicle>(api.post(`/vehicles/${id}/verify`, data)),
  stopSending: (id: number, data: { reason?: string }) =>
    unwrap<Vehicle>(api.post(`/vehicles/${id}/stop-sending`, data)),
  cancelRegistration: (id: number, data: { reason?: string }) =>
    unwrap<Vehicle>(api.post(`/vehicles/${id}/cancel-registration`, data)),
  assignSlot: (id: number, slotId: number) =>
    unwrap<Vehicle>(api.post(`/vehicles/${id}/parking-slot`, { slotId })),
  unassignSlot: (id: number) =>
    unwrap<Vehicle>(api.delete(`/vehicles/${id}/parking-slot`)),
};

export const vehicleFeeService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<VehicleFee>>(api.get('/vehicle-fees', { params: { page, size } })),
  listByVehicle: (vehicleId: number, page = 0, size = 20) =>
    unwrap<Page<VehicleFee>>(api.get(`/vehicle-fees/vehicle/${vehicleId}`, { params: { page, size } })),
  listByVehicleAndMonth: (vehicleId: number, monthYear: string, page = 0, size = 20) =>
    unwrap<Page<VehicleFee>>(
      api.get(`/vehicle-fees/vehicle/${vehicleId}/month/${monthYear}`, { params: { page, size } }),
    ),
  create: (data: VehicleFeeRequest) => unwrap<VehicleFee>(api.post('/vehicle-fees', data)),
  update: (id: number, data: VehicleFeeRequest) =>
    unwrap<VehicleFee>(api.put(`/vehicle-fees/${id}`, data)),
  createDayTicket: (data: VehicleFeeRequest) => unwrap<VehicleFee>(api.post('/vehicle-fees/day-ticket', data)),
  renew: (id: number) => unwrap<VehicleFee>(api.post(`/vehicle-fees/${id}/renew`)),
  markPaid: (id: number) => unwrap<VehicleFee>(api.patch(`/vehicle-fees/${id}/mark-as-paid`)),
  remove: (id: number) => unwrap<void>(api.delete(`/vehicle-fees/${id}`)),
};

/** Vehicle fee configs are returned without the envelope (raw body). */
export const vehicleFeeConfigService = {
  async listAll(): Promise<VehicleFeeConfig[]> {
    const response = await api.get<VehicleFeeConfig[]>('/vehicle-fee-configs');
    return response.data;
  },
  async create(data: VehicleFeeConfigRequest): Promise<VehicleFeeConfig> {
    const response = await api.post<VehicleFeeConfig>('/vehicle-fee-configs', data);
    return response.data;
  },
  async update(id: number, data: VehicleFeeConfigRequest): Promise<VehicleFeeConfig> {
    const response = await api.put<VehicleFeeConfig>(`/vehicle-fee-configs/${id}`, data);
    return response.data;
  },
  remove: (id: number) => api.delete(`/vehicle-fee-configs/${id}`),
};
