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
  };
  auth: {
    signInSubtitle: string; username: string; password: string; signIn: string;
    createAccount: string; forgotPassword: string;
  };
  profile: {
    restrictedTitle: string; restrictedBody: string;
  };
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
    moreActions: 'More actions',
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
    moreActions: 'Thao tác khác',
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
};

export const dictionaries: Record<LocaleCode, Dictionary> = { en, vi };
