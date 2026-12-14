// Dictionary tập trung cho i18n. Mọi text dùng chung (menu, nút chung, trang xác thực)
// lấy từ đây qua useLocale().t — bước VI/EN tiếp theo chỉ cần bổ sung key + bản dịch,
// không phải đụng lại cấu trúc provider/component.
export interface Dictionary {
  menu: {
    dashboard: string; households: string; residents: string; apartments: string;
    fees: string; feeBatches: string; invoices: string; paymentStatus: string;
    populationStatistics: string; feeParkingStatistics: string; utilityBills: string;
    vehicles: string; vehicleFees: string; vehicleFeeConfigs: string; donations: string;
    residentDonations: string; donationTypes: string; parkingSlots: string;
    donationCampaigns: string; populationChanges: string; residencyProfiles: string;
    complaints: string; notifications: string; profile: string; users: string; history: string;
  };
  menuGroups: {
    overview: string; residents: string; billing: string; vehicles: string;
    donations: string; operations: string; statistics: string; system: string;
  };
  common: {
    logout: string; edit: string; delete: string; actions: string;
    noRecords: string; language: string; back: string; totalRecords: string; moreActions: string;
    search: string; create: string; saveChanges: string; cancel: string; confirm: string;
    view: string; yes: string; no: string; all: string; status: string; type: string;
    date: string; amount: string; name: string; description: string; code: string; month: string; household: string;
  };
  auth: {
    signInSubtitle: string; username: string; password: string; signIn: string;
    createAccount: string; forgotPassword: string;
  };
  profile: {
    restrictedTitle: string; restrictedBody: string;
  };
  // Text riêng từng trang nghiệp vụ (tiêu đề trang đã có ở menu). Key thiếu sẽ
  // hiện undefined — test EN mặc định bắt lỗi này vì locator theo nhãn tiếng Anh.
  pages: Record<string, Record<string, string>>;
}

export type LocaleCode = 'en' | 'vi';

export const en: Dictionary = {
  menu: {
    dashboard: 'Dashboard', households: 'Households', residents: 'Residents',
    apartments: 'Apartments', fees: 'Fees', feeBatches: 'Fee Batches', invoices: 'Invoices',
    paymentStatus: 'Payment Status', populationStatistics: 'Population Statistics',
    feeParkingStatistics: 'Fee & Parking Statistics', utilityBills: 'Utility Bills',
    vehicles: 'Vehicles', vehicleFees: 'Vehicle Fees', vehicleFeeConfigs: 'Vehicle Fee Configs',
    donations: 'Donations', residentDonations: 'Resident Donations',
    donationTypes: 'Donation Types', parkingSlots: 'Parking Slots',
    donationCampaigns: 'Donation Campaigns', populationChanges: 'Population Changes',
    residencyProfiles: 'Residency Profiles', complaints: 'Complaints',
    notifications: 'Notifications', profile: 'Profile', users: 'Users', history: 'History',
  },
  menuGroups: {
    overview: 'Overview', residents: 'Residents', billing: 'Billing', vehicles: 'Vehicles',
    donations: 'Donations', operations: 'Operations', statistics: 'Statistics', system: 'System',
  },
  common: {
    logout: 'Log out', edit: 'Edit', delete: 'Delete', actions: 'Actions',
    noRecords: 'No records yet.', language: 'Language', back: 'Back', totalRecords: '{total} records',
    moreActions: 'More actions', search: 'Search', create: 'Create', saveChanges: 'Save changes',
    cancel: 'Cancel', confirm: 'Confirm', view: 'View', yes: 'Yes', no: 'No', all: 'All',
    status: 'Status', type: 'Type', date: 'Date', amount: 'Amount', name: 'Name',
    description: 'Description', code: 'Code', month: 'Month', household: 'Household',
  },
  auth: {
    signInSubtitle: 'Apartment management — sign in', username: 'Username',
    password: 'Password', signIn: 'Sign in', createAccount: 'Create account',
    forgotPassword: 'Forgot password',
  },
  profile: {
    restrictedTitle: 'You must change your password before continuing.',
    restrictedBody: 'Use the Change password form below — after a successful change, the rest of the system (Dashboard, households, fees…) unlocks automatically.',
  },
  pages: {
    dashboard: {
      manageHouseholds: 'Manage households', manageResidents: 'Manage residents',
      viewCampaigns: 'View campaigns', reviewChanges: 'Review changes', viewPaymentStatus: 'View payment status',
      activeDonationCampaigns: 'Active donation campaigns', pendingPopulationChanges: 'Pending population changes',
      feesExpected: 'Fees expected ({month})', feesCollected: 'Fees collected ({month})', collectionRate: 'Collection rate ({month})',
      loadError: 'Could not load dashboard data. Is the backend running and are you signed in?',
    },
    donationTypes: {
      newType: 'New donation type', searchKeyword: 'Search keyword', activeOnly: 'Active only',
      applying: 'Applying', updated: 'Updated', details: 'Details', stopApplying: 'Stop applying',
      createTitle: 'Create donation type', editTitle: 'Edit donation type',
      created: 'Donation type created.', updatedMsg: 'Donation type updated.', stopped: 'Donation type stopped applying.',
      detailTitle: 'Detail — {name}', campaign: 'Campaign', start: 'Start', end: 'End',
    },
    parkingSlots: {
      newSlot: 'New parking slot', slotCodeContains: 'Slot code contains', freeSlotsOnly: 'Free slots only',
      area: 'Area', currentVehicle: 'Current vehicle', viewVehicle: 'View vehicle', stopUsing: 'Stop using',
      createTitle: 'Create parking slot', editTitle: 'Edit parking slot', createSlot: 'Create slot',
      created: 'Parking slot created.', updatedMsg: 'Parking slot updated.', stopped: 'Parking slot stopped.',
      vehicleAtSlot: 'Vehicle at slot {code}', plate: 'Plate', vehicleType: 'Type', apartment: 'Apartment',
      headOfHousehold: 'Head of household', noVehicle: 'No vehicle is currently parked here.',
      statusStopped: 'STOPPED', statusOccupied: 'OCCUPIED', statusEmpty: 'EMPTY',
    },
    vehicleFeeConfigs: {
      newConfig: 'New config', vehicleType: 'Vehicle type', ticketType: 'Ticket type', price: 'Price',
      createTitle: 'Create config', editTitle: 'Edit config', monthly: 'MONTHLY', daily: 'DAILY',
    },
    utilityBills: {
      newBill: 'New bill', paid: 'Paid', householdId: 'Household ID', paidDate: 'Paid date', markPaid: 'Mark paid',
      createTitle: 'Create bill', editTitle: 'Edit bill', monthLabel: 'Month (yyyy-MM)',
      typeElectricity: 'ELECTRICITY', typeWater: 'WATER', typeInternet: 'INTERNET',
    },
    vehicleFees: {
      newFee: 'New fee', queryVehicle: 'Query vehicle', selectVehicle: 'Select vehicle',
      queryMonth: 'Query month (yyyy-MM)', searchByVehicle: 'Search by vehicle', showAll: 'Show all',
      vehicleId: 'Vehicle ID', ticket: 'Ticket', validFrom: 'Valid from', validTo: 'Valid to',
      markPaid: 'Mark paid', renew: 'Renew', createTitle: 'Create fee', editTitle: 'Edit fee',
      monthLabel: 'Month (yyyy-MM)', dayForDaily: 'Day (for daily)', divider: 'Vehicle fee',
      monthly: 'MONTHLY', daily: 'DAILY', vehicle: 'Vehicle', ticketType: 'Ticket type',
    },
  },
};

export const vi: Dictionary = {
  menu: {
    dashboard: 'Tổng quan', households: 'Hộ gia đình', residents: 'Cư dân',
    apartments: 'Căn hộ', fees: 'Khoản phí', feeBatches: 'Đợt thu phí', invoices: 'Hóa đơn',
    paymentStatus: 'Trạng thái thanh toán', populationStatistics: 'Thống kê dân cư',
    feeParkingStatistics: 'Thống kê phí & bãi xe', utilityBills: 'Hóa đơn điện nước',
    vehicles: 'Phương tiện', vehicleFees: 'Phí phương tiện', vehicleFeeConfigs: 'Cấu hình phí phương tiện',
    donations: 'Đóng góp', residentDonations: 'Đóng góp của tôi',
    donationTypes: 'Loại đóng góp', parkingSlots: 'Chỗ đỗ xe',
    donationCampaigns: 'Chiến dịch đóng góp', populationChanges: 'Biến động dân cư',
    residencyProfiles: 'Hồ sơ cư trú', complaints: 'Khiếu nại', notifications: 'Thông báo',
    profile: 'Hồ sơ', users: 'Người dùng', history: 'Lịch sử',
  },
  menuGroups: {
    overview: 'Tổng quan', residents: 'Dân cư', billing: 'Thu phí', vehicles: 'Phương tiện',
    donations: 'Đóng góp', operations: 'Vận hành', statistics: 'Thống kê', system: 'Hệ thống',
  },
  common: {
    logout: 'Đăng xuất', edit: 'Sửa', delete: 'Xóa', actions: 'Thao tác',
    noRecords: 'Chưa có bản ghi nào.', language: 'Ngôn ngữ', back: 'Quay lại', totalRecords: '{total} bản ghi',
    moreActions: 'Thao tác khác', search: 'Tìm kiếm', create: 'Tạo mới', saveChanges: 'Lưu thay đổi',
    cancel: 'Hủy', confirm: 'Xác nhận', view: 'Xem', yes: 'Có', no: 'Không', all: 'Tất cả',
    status: 'Trạng thái', type: 'Loại', date: 'Ngày', amount: 'Số tiền', name: 'Tên',
    description: 'Mô tả', code: 'Mã', month: 'Tháng', household: 'Hộ gia đình',
  },
  auth: {
    signInSubtitle: 'Quản lý chung cư — đăng nhập', username: 'Tên đăng nhập',
    password: 'Mật khẩu', signIn: 'Đăng nhập', createAccount: 'Tạo tài khoản',
    forgotPassword: 'Quên mật khẩu',
  },
  profile: {
    restrictedTitle: 'Bạn phải đổi mật khẩu trước khi tiếp tục.',
    restrictedBody: 'Hãy dùng biểu mẫu Đổi mật khẩu bên dưới — sau khi đổi thành công, toàn bộ hệ thống (Tổng quan, hộ gia đình, phí…) sẽ mở khóa tự động.',
  },
  pages: {
    dashboard: {
      manageHouseholds: 'Quản lý hộ gia đình', manageResidents: 'Quản lý cư dân',
      viewCampaigns: 'Xem chiến dịch', reviewChanges: 'Duyệt thay đổi', viewPaymentStatus: 'Xem trạng thái thanh toán',
      activeDonationCampaigns: 'Chiến dịch đóng góp đang mở', pendingPopulationChanges: 'Biến động dân cư chờ duyệt',
      feesExpected: 'Phí dự thu ({month})', feesCollected: 'Phí đã thu ({month})', collectionRate: 'Tỷ lệ thu ({month})',
      loadError: 'Không tải được dữ liệu tổng quan. Backend có đang chạy và bạn đã đăng nhập chưa?',
    },
    donationTypes: {
      newType: 'Loại đóng góp mới', searchKeyword: 'Tìm theo từ khóa', activeOnly: 'Chỉ đang áp dụng',
      applying: 'Đang áp dụng', updated: 'Cập nhật', details: 'Chi tiết', stopApplying: 'Ngừng áp dụng',
      createTitle: 'Tạo loại đóng góp', editTitle: 'Sửa loại đóng góp',
      created: 'Đã tạo loại đóng góp.', updatedMsg: 'Đã cập nhật loại đóng góp.', stopped: 'Đã ngừng áp dụng loại đóng góp.',
      detailTitle: 'Chi tiết — {name}', campaign: 'Chiến dịch', start: 'Bắt đầu', end: 'Kết thúc',
    },
    parkingSlots: {
      newSlot: 'Chỗ đỗ mới', slotCodeContains: 'Mã chỗ chứa', freeSlotsOnly: 'Chỉ chỗ trống',
      area: 'Khu vực', currentVehicle: 'Xe hiện tại', viewVehicle: 'Xem xe', stopUsing: 'Ngừng sử dụng',
      createTitle: 'Tạo chỗ đỗ xe', editTitle: 'Sửa chỗ đỗ xe', createSlot: 'Tạo chỗ đỗ',
      created: 'Đã tạo chỗ đỗ xe.', updatedMsg: 'Đã cập nhật chỗ đỗ xe.', stopped: 'Đã ngừng sử dụng chỗ đỗ.',
      vehicleAtSlot: 'Xe tại chỗ {code}', plate: 'Biển số', vehicleType: 'Loại xe', apartment: 'Căn hộ',
      headOfHousehold: 'Chủ hộ', noVehicle: 'Hiện không có xe nào đỗ tại đây.',
      statusStopped: 'Đã ngừng', statusOccupied: 'Có xe', statusEmpty: 'Trống',
    },
    vehicleFeeConfigs: {
      newConfig: 'Cấu hình mới', vehicleType: 'Loại xe', ticketType: 'Loại vé', price: 'Giá',
      createTitle: 'Tạo cấu hình phí xe', editTitle: 'Sửa cấu hình phí xe', monthly: 'Theo tháng', daily: 'Theo ngày',
    },
    utilityBills: {
      newBill: 'Hóa đơn mới', paid: 'Đã trả', householdId: 'ID hộ gia đình', paidDate: 'Ngày trả', markPaid: 'Đánh dấu đã trả',
      createTitle: 'Tạo hóa đơn tiện ích', editTitle: 'Sửa hóa đơn tiện ích', monthLabel: 'Tháng (yyyy-MM)',
      typeElectricity: 'Điện', typeWater: 'Nước', typeInternet: 'Internet',
    },
    vehicleFees: {
      newFee: 'Phí xe mới', queryVehicle: 'Tra theo xe', selectVehicle: 'Chọn xe',
      queryMonth: 'Tháng tra cứu (yyyy-MM)', searchByVehicle: 'Tìm theo xe', showAll: 'Hiện tất cả',
      vehicleId: 'ID phương tiện', ticket: 'Vé', validFrom: 'Hiệu lực từ', validTo: 'Hiệu lực đến',
      markPaid: 'Đánh dấu đã trả', renew: 'Gia hạn', createTitle: 'Tạo phí xe tháng', editTitle: 'Sửa phí xe tháng',
      monthLabel: 'Tháng (yyyy-MM)', dayForDaily: 'Ngày (cho vé ngày)', divider: 'Phí xe',
      monthly: 'Theo tháng', daily: 'Theo ngày', vehicle: 'Phương tiện', ticketType: 'Loại vé',
    },
  },
};

export const dictionaries: Record<LocaleCode, Dictionary> = { en, vi };
