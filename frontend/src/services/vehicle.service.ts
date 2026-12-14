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
}

export const parkingSlotService = {
  listFree: () => unwrap<ParkingSlot[]>(api.get('/parking-slots', { params: { free: true } })),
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
  create: (data: VehicleRequest) => unwrap<Vehicle>(api.post('/vehicles', data)),
  update: (id: number, data: VehicleRequest) => unwrap<Vehicle>(api.put(`/vehicles/${id}`, data)),
  remove: (id: number) => unwrap<void>(api.delete(`/vehicles/${id}`)),
  toggleStatus: (id: number) => unwrap<Vehicle>(api.patch(`/vehicles/${id}/toggle-status`)),
};

export const vehicleFeeService = {
  list: (page = 0, size = 20) =>
    unwrap<Page<VehicleFee>>(api.get('/vehicle-fees', { params: { page, size } })),
  create: (data: VehicleFeeRequest) => unwrap<VehicleFee>(api.post('/vehicle-fees', data)),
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
