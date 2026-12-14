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
    clear: string; previous: string; next: string; phone: string; email: string; apartment: string;
    resident: string; residents: string; male: string; female: string; other: string;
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
    description: 'Description', code: 'Code', month: 'Month', household: 'Household', clear: 'Clear',
    previous: 'Previous', next: 'Next', phone: 'Phone', email: 'Email', apartment: 'Apartment',
    resident: 'Resident', residents: 'Residents', male: 'MALE', female: 'FEMALE', other: 'OTHER',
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
    residencyProfiles: {
      exportCsv: 'Export CSV', exportPrint: 'Export PRINT', buildProfile: 'Build profile', scope: 'Scope',
      allApartments: 'All apartments', oneApartment: 'One apartment', oneHousehold: 'One household', oneResident: 'One resident',
      fromDate: 'From date', toDate: 'To date', agencyName: 'Agency name', documentNumber: 'Document number',
      includeContact: 'Include contact', includeChangeReason: 'Include change reason', previewProfile: 'Preview profile',
      exported: 'Residency profile exported ({format}).', period: 'Period', to: 'to', agency: 'Agency',
      document: 'Document', createdBy: 'Created by', apartmentsCount: 'Apartments', memberRows: 'Member rows',
      distinctResidents: 'Distinct residents', owners: 'Owners', area: 'Area', floor: 'Floor',
      statusAtEnd: 'Status at end', fullName: 'Full name', birthYear: 'Birth year', gender: 'Gender',
      head: 'Head', plannedEnd: 'Planned end', departure: 'Departure', changes: 'Changes',
      pageSize: 'Page size', pageTotal: 'Page {page} · {total} apartments total', start: 'Start', end: 'End',
    },
    populationChanges: {
      newChange: 'New population change', filterByResident: 'Filter by resident', allResidents: 'All residents',
      filterByHousehold: 'Filter by household', allHouseholds: 'All households',
      start: 'Start', end: 'End', approved: 'Approved', pending: 'Pending', extendStay: 'Extend stay',
      newRequestTitle: 'New request', submitRequest: 'Submit request', changeDivider: 'Change',
      selectResident: 'Select resident', periodDivider: 'Period', startDate: 'Start date', endDate: 'End date',
      reasonDivider: 'Reason and addresses', reason: 'Reason', destinationAddress: 'Destination address',
      sourceAddress: 'Source address', headDivider: 'Head of household', newHead: 'New head of household',
      selectNewHead: 'Select new head', endHouseholdInstead: 'End the household instead',
      extendTitle: 'Extend temporary residence — {name}',
      extendHint: 'Only within the 15-day window before the expected end date ({date}); the new end date must be later and no more than 2 years after it.',
      newEndDate: 'New end date', confirmExtension: 'Confirm extension',
      detailTitle: 'Detail — {type}', destination: 'Destination', source: 'Source', recordedBy: 'Recorded by',
      chooseNewHeadError: 'Choose a new head or end the household',
      recorded: 'Population change recorded and effective immediately.', extended: 'Temporary residence extended.',
      typeMoveIn: 'MOVE_IN', typeMoveOut: 'MOVE_OUT', typeTemporaryResidence: 'TEMPORARY_RESIDENCE',
      typeTemporaryAbsence: 'TEMPORARY_ABSENCE', typeBirth: 'BIRTH', typeDeath: 'DEATH', typeChangeInfo: 'CHANGE_INFO',
    },
    apartments: {
      newApartment: 'New apartment', createTitle: 'Create apartment', editTitle: 'Edit apartment',
      apartmentNumber: 'Apartment number', floor: 'Floor', areaLabel: 'Area (m²)',
      ownersEffectiveDate: 'Owners effective date', initialOwners: 'Initial owners',
      ownerType: 'Owner type', ownerName: 'Owner name', ownerPhone: 'Owner phone', ownerEmail: 'Owner email',
      startDate: 'Start date', removeOwner: 'Remove owner', addOwner: 'Add owner',
      areaFrom: 'Area from', areaTo: 'Area to', allOccupancy: 'All occupancy', occupied: 'Occupied',
      empty: 'Empty', areaM2: 'Area m²', activeOwners: 'Active owners', pageOf: 'Page {page} · {total} total',
      detailTitle: 'Detail — {number}', area: 'Area', currentHousehold: 'Current household',
      noHousehold: 'No household is living in this apartment.', start: 'Start', end: 'End',
      effectiveEnd: 'Effective end', endReason: 'End reason',
      editOwnership: 'Edit ownership', endOwnership: 'End ownership', replaceOwnership: 'Replace ownership',
      addOwnership: 'Add ownership', ownershipHistory: 'Ownership history',
      newOwnerName: 'New owner name', ownershipEndDate: 'Ownership end date',
      createOwnership: 'Create ownership', saveOwnership: 'Save ownership',
      confirmEndOwnership: 'Confirm end ownership', confirmReplaceOwnership: 'Confirm replace ownership',
      created: 'Apartment created.', updatedMsg: 'Apartment updated.', ownershipAdded: 'Ownership added.',
      ownershipUpdated: 'Ownership updated.', ownershipEnded: 'Ownership ended.', ownershipReplaced: 'Ownership replaced.',
      ownerIndividual: 'INDIVIDUAL', ownerOrganization: 'ORGANIZATION',
    },
    residents: {
      newResident: 'New resident', apartmentNumber: 'Apartment number', fullName: 'Full name',
      phoneDigits: 'Phone (digits, min 3)', residencyScope: 'Residency scope', residing: 'Residing',
      ended: 'Ended', residencyStatus: 'Residency status', allResidencyStatuses: 'All residency statuses',
      permanent: 'Permanent', temporaryResidence: 'Temporary residence', temporaryAbsence: 'Temporary absence',
      deceased: 'DECEASED', dateOfBirth: 'Date of birth', gender: 'Gender', idCard: 'ID card',
      relationship: 'Relationship', householdRole: 'Household role', expectedEnd: 'Expected end',
      owner: 'Owner', details: 'Details', pageOf: 'Page {page} · {total} total',
      addTitle: 'Add resident', editTitle: 'Edit resident', contact: 'Contact',
      selectHousehold: 'Select household', idCardNumber: 'ID card number', phoneNumber: 'Phone number',
      relationshipWithOwner: 'Relationship with owner', householdOwner: 'Household owner',
      detailTitle: 'Detail — {name}', householdStatus: 'Household status', currentHousehold: 'Current household',
      lastHousehold: 'Last household', head: 'Head', role: 'Role', populationHistory: 'Population history',
      start: 'Start', end: 'End', reason: 'Reason',
      relOwner: 'OWNER', relSpouse: 'SPOUSE', relChild: 'CHILD', relParent: 'PARENT', relSibling: 'SIBLING',
      relGrandparent: 'GRANDPARENT', relGrandchild: 'GRANDCHILD', relRelative: 'RELATIVE',
      statusActive: 'ACTIVE', statusEnded: 'ENDED',
    },
    households: {
      newHousehold: 'New household', createTitle: 'Create household', householdCodeLabel: 'Household code (blank = auto)',
      selectApartment: 'Select apartment', headOfHousehold: 'Head of household', headSource: 'Head source',
      newHeadProfile: 'New head profile', formerResidentProfile: 'Former resident profile',
      headFullName: 'Head full name', headDateOfBirth: 'Head date of birth', headGender: 'Head gender',
      headPhone: 'Head phone', headEmail: 'Head email', formerResident: 'Former resident',
      selectFormerResident: 'Select former resident', moveIn: 'Move-in', moveInDate: 'Move-in date',
      moveInReason: 'Move-in reason', contact: 'Contact', contactPhone: 'Contact phone', contactEmail: 'Contact email',
      editContactTitle: 'Edit household contact — {code}', contactPhoneNumber: 'Contact phone number',
      saveContact: 'Save contact', changeHeadTitle: 'Change head of household — {code}',
      newHeadResident: 'New head resident', confirmChangeHead: 'Confirm change head',
      endTitle: 'End household — {code}', endDate: 'End date', endReason: 'End reason', confirmEnd: 'Confirm end household',
      searchKeyword: 'Search keyword', areaM2: 'Area m²', owner: 'Owner', details: 'Details',
      changeHead: 'Change head', endHousehold: 'End household', pageOf: 'Page {page} · {total} total',
      detailTitle: 'Detail — {code}', endedDate: 'Ended date', head: 'Head', currentHead: ' (current head)',
      lastHead: ' (last head)', contactPhoneColon: 'Contact phone:', contactEmailColon: 'Contact email:',
      member: 'Member', relationship: 'Relationship', latestChange: 'Latest change', leaveChange: 'Leave change',
      created: 'Household created.', contactUpdated: 'Household contact updated.',
      headChanged: 'Head of household changed.', ended: 'Household ended.',
      statusActive: 'ACTIVE', statusEnded: 'ENDED',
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
    description: 'Mô tả', code: 'Mã', month: 'Tháng', household: 'Hộ gia đình', clear: 'Xóa lọc',
    previous: 'Trang trước', next: 'Trang sau', phone: 'Điện thoại', email: 'Email', apartment: 'Căn hộ',
    resident: 'Cư dân', residents: 'Cư dân', male: 'Nam', female: 'Nữ', other: 'Khác',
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
    residencyProfiles: {
      exportCsv: 'Xuất CSV', exportPrint: 'Xuất PRINT', buildProfile: 'Tạo hồ sơ', scope: 'Phạm vi',
      allApartments: 'Mọi căn hộ', oneApartment: 'Một căn hộ', oneHousehold: 'Một hộ gia đình', oneResident: 'Một cư dân',
      fromDate: 'Từ ngày', toDate: 'Đến ngày', agencyName: 'Tên cơ quan', documentNumber: 'Số văn bản',
      includeContact: 'Bao gồm liên hệ', includeChangeReason: 'Bao gồm lý do biến động', previewProfile: 'Xem trước hồ sơ',
      exported: 'Đã xuất hồ sơ cư trú ({format}).', period: 'Kỳ', to: 'đến', agency: 'Cơ quan',
      document: 'Văn bản', createdBy: 'Người tạo', apartmentsCount: 'Căn hộ', memberRows: 'Dòng thành viên',
      distinctResidents: 'Cư dân khác nhau', owners: 'Chủ sở hữu', area: 'Diện tích', floor: 'Tầng',
      statusAtEnd: 'Tình trạng cuối kỳ', fullName: 'Họ tên', birthYear: 'Năm sinh', gender: 'Giới tính',
      head: 'Chủ hộ', plannedEnd: 'Kết thúc dự kiến', departure: 'Rời đi', changes: 'Biến động',
      pageSize: 'Số dòng/trang', pageTotal: 'Trang {page} · Tổng {total} căn hộ', start: 'Bắt đầu', end: 'Kết thúc',
    },
    populationChanges: {
      newChange: 'Biến động dân cư mới', filterByResident: 'Lọc theo cư dân', allResidents: 'Mọi cư dân',
      filterByHousehold: 'Lọc theo hộ gia đình', allHouseholds: 'Mọi hộ gia đình',
      start: 'Bắt đầu', end: 'Kết thúc', approved: 'Đã duyệt', pending: 'Chờ duyệt', extendStay: 'Gia hạn tạm trú',
      newRequestTitle: 'Yêu cầu mới', submitRequest: 'Gửi yêu cầu', changeDivider: 'Biến động',
      selectResident: 'Chọn cư dân', periodDivider: 'Thời gian', startDate: 'Ngày bắt đầu', endDate: 'Ngày kết thúc',
      reasonDivider: 'Lý do và địa chỉ', reason: 'Lý do', destinationAddress: 'Địa chỉ chuyển đến',
      sourceAddress: 'Địa chỉ nguồn', headDivider: 'Chủ hộ', newHead: 'Chủ hộ mới',
      selectNewHead: 'Chọn chủ hộ mới', endHouseholdInstead: 'Kết thúc hộ thay thế',
      extendTitle: 'Gia hạn tạm trú — {name}',
      extendHint: 'Chỉ trong 15 ngày trước ngày kết thúc dự kiến ({date}); ngày kết thúc mới phải muộn hơn và không quá 2 năm sau ngày đó.',
      newEndDate: 'Ngày kết thúc mới', confirmExtension: 'Xác nhận gia hạn',
      detailTitle: 'Chi tiết — {type}', destination: 'Nơi đến', source: 'Nơi đi', recordedBy: 'Người ghi nhận',
      chooseNewHeadError: 'Chọn chủ hộ mới hoặc kết thúc hộ gia đình',
      recorded: 'Đã ghi nhận biến động và có hiệu lực ngay.', extended: 'Đã gia hạn tạm trú.',
      typeMoveIn: 'Chuyển đến', typeMoveOut: 'Chuyển đi', typeTemporaryResidence: 'Tạm trú',
      typeTemporaryAbsence: 'Tạm vắng', typeBirth: 'Sinh mới', typeDeath: 'Qua đời', typeChangeInfo: 'Thay đổi thông tin',
    },
    apartments: {
      newApartment: 'Căn hộ mới', createTitle: 'Tạo căn hộ', editTitle: 'Sửa căn hộ',
      apartmentNumber: 'Số căn hộ', floor: 'Tầng', areaLabel: 'Diện tích (m²)',
      ownersEffectiveDate: 'Ngày hiệu lực chủ sở hữu', initialOwners: 'Chủ sở hữu ban đầu',
      ownerType: 'Loại chủ sở hữu', ownerName: 'Tên chủ sở hữu', ownerPhone: 'Điện thoại chủ sở hữu', ownerEmail: 'Email chủ sở hữu',
      startDate: 'Ngày bắt đầu', removeOwner: 'Xóa chủ sở hữu', addOwner: 'Thêm chủ sở hữu',
      areaFrom: 'Diện tích từ', areaTo: 'Diện tích đến', allOccupancy: 'Mọi tình trạng', occupied: 'Có người ở',
      empty: 'Trống', areaM2: 'Diện tích m²', activeOwners: 'Chủ sở hữu hiện tại', pageOf: 'Trang {page} · Tổng {total}',
      detailTitle: 'Chi tiết — {number}', area: 'Diện tích', currentHousehold: 'Hộ hiện tại',
      noHousehold: 'Hiện không có hộ nào sinh sống trong căn hộ này.', start: 'Bắt đầu', end: 'Kết thúc',
      effectiveEnd: 'Ngày kết thúc hiệu lực', endReason: 'Lý do kết thúc',
      editOwnership: 'Sửa sở hữu', endOwnership: 'Kết thúc sở hữu', replaceOwnership: 'Thay chủ sở hữu',
      addOwnership: 'Thêm sở hữu', ownershipHistory: 'Lịch sử sở hữu',
      newOwnerName: 'Tên chủ sở hữu mới', ownershipEndDate: 'Ngày kết thúc sở hữu',
      createOwnership: 'Tạo sở hữu', saveOwnership: 'Lưu sở hữu',
      confirmEndOwnership: 'Xác nhận kết thúc sở hữu', confirmReplaceOwnership: 'Xác nhận thay chủ sở hữu',
      created: 'Đã tạo căn hộ.', updatedMsg: 'Đã cập nhật căn hộ.', ownershipAdded: 'Đã thêm sở hữu.',
      ownershipUpdated: 'Đã cập nhật sở hữu.', ownershipEnded: 'Đã kết thúc sở hữu.', ownershipReplaced: 'Đã thay chủ sở hữu.',
      ownerIndividual: 'Cá nhân', ownerOrganization: 'Tổ chức',
    },
    residents: {
      newResident: 'Cư dân mới', apartmentNumber: 'Số căn hộ', fullName: 'Họ tên',
      phoneDigits: 'Điện thoại (chữ số, tối thiểu 3)', residencyScope: 'Phạm vi cư trú', residing: 'Đang cư trú',
      ended: 'Đã kết thúc', residencyStatus: 'Tình trạng cư trú', allResidencyStatuses: 'Mọi tình trạng cư trú',
      permanent: 'Thường trú', temporaryResidence: 'Tạm trú', temporaryAbsence: 'Tạm vắng',
      deceased: 'Đã mất', dateOfBirth: 'Ngày sinh', gender: 'Giới tính', idCard: 'Số CCCD',
      relationship: 'Quan hệ', householdRole: 'Vai trò trong hộ', expectedEnd: 'Dự kiến kết thúc',
      owner: 'Chủ sở hữu', details: 'Chi tiết', pageOf: 'Trang {page} · Tổng {total}',
      addTitle: 'Thêm cư dân', editTitle: 'Sửa cư dân', contact: 'Liên hệ',
      selectHousehold: 'Chọn hộ gia đình', idCardNumber: 'Số CCCD', phoneNumber: 'Số điện thoại',
      relationshipWithOwner: 'Quan hệ với chủ sở hữu', householdOwner: 'Chủ hộ',
      detailTitle: 'Chi tiết — {name}', householdStatus: 'Trạng thái hộ', currentHousehold: 'Hộ hiện tại',
      lastHousehold: 'Hộ cuối cùng', head: 'Chủ hộ', role: 'Vai trò', populationHistory: 'Lịch sử biến động',
      start: 'Bắt đầu', end: 'Kết thúc', reason: 'Lý do',
      relOwner: 'Chủ sở hữu', relSpouse: 'Vợ/chồng', relChild: 'Con', relParent: 'Cha mẹ', relSibling: 'Anh chị em',
      relGrandparent: 'Ông bà', relGrandchild: 'Cháu', relRelative: 'Họ hàng',
      statusActive: 'Đang hoạt động', statusEnded: 'Đã kết thúc',
    },
    households: {
      newHousehold: 'Hộ gia đình mới', createTitle: 'Tạo hộ gia đình', householdCodeLabel: 'Mã hộ (trống = tự sinh)',
      selectApartment: 'Chọn căn hộ', headOfHousehold: 'Chủ hộ', headSource: 'Nguồn chủ hộ',
      newHeadProfile: 'Hồ sơ chủ hộ mới', formerResidentProfile: 'Hồ sơ cựu cư dân',
      headFullName: 'Họ tên chủ hộ', headDateOfBirth: 'Ngày sinh chủ hộ', headGender: 'Giới tính chủ hộ',
      headPhone: 'Điện thoại chủ hộ', headEmail: 'Email chủ hộ', formerResident: 'Cựu cư dân',
      selectFormerResident: 'Chọn cựu cư dân', moveIn: 'Chuyển đến', moveInDate: 'Ngày chuyển đến',
      moveInReason: 'Lý do chuyển đến', contact: 'Liên hệ', contactPhone: 'Điện thoại liên hệ', contactEmail: 'Email liên hệ',
      editContactTitle: 'Sửa liên hệ hộ {code}', contactPhoneNumber: 'Số điện thoại liên hệ',
      saveContact: 'Lưu liên hệ', changeHeadTitle: 'Đổi chủ hộ — {code}',
      newHeadResident: 'Chủ hộ mới',
      confirmChangeHead: 'Xác nhận đổi chủ hộ',
      endTitle: 'Kết thúc hộ — {code}', endDate: 'Ngày kết thúc', endReason: 'Lý do kết thúc', confirmEnd: 'Xác nhận kết thúc hộ',
      searchKeyword: 'Tìm theo từ khóa', areaM2: 'Diện tích m²', owner: 'Chủ sở hữu', details: 'Chi tiết',
      changeHead: 'Đổi chủ hộ', endHousehold: 'Kết thúc hộ', pageOf: 'Trang {page} · Tổng {total}',
      detailTitle: 'Chi tiết — {code}', endedDate: 'Ngày kết thúc', head: 'Chủ hộ', currentHead: ' (chủ hộ hiện tại)',
      lastHead: ' (chủ hộ cuối)', contactPhoneColon: 'Điện thoại liên hệ:', contactEmailColon: 'Email liên hệ:',
      member: 'Thành viên', relationship: 'Quan hệ', latestChange: 'Biến động gần nhất', leaveChange: 'Biến động rời đi',
      created: 'Đã tạo hộ gia đình.', contactUpdated: 'Đã cập nhật liên hệ hộ gia đình.',
      headChanged: 'Đã đổi chủ hộ.', ended: 'Đã kết thúc hộ gia đình.',
      statusActive: 'Đang hoạt động', statusEnded: 'Đã kết thúc',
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
