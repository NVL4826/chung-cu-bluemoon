# Kế hoạch bổ sung Frontend: nối đủ tính năng Backend + sửa endpoint cũ/hỏng

- **Ngày lập:** 2026-12-14
- **Cơ sở:** rà soát đối chiếu 26 controller Backend với 18 trang / 12 service Frontend hiện tại.
  Backend đã đạt FULL 62/62 UC ở mức API; Frontend mới phủ CRUD cơ bản của các đợt đầu, nhiều
  tính năng của các đợt B/C chưa có giao diện và một số trang cũ đã lệch khỏi API hiện tại.
- **Phạm vi:** chỉ sửa Frontend (`frontend/`). Backend giữ nguyên; nếu trong lúc làm phát hiện
  contract Backend thiếu thì dừng lại báo cáo, không tự sửa Backend.
- **Trạng thái:** chưa triển khai — chờ duyệt.

## Nguyên tắc chung cho mọi đợt

- Giữ pattern hiện có: `services/*.service.ts` dùng `unwrap`/`fetchAllPages`, trang dùng
  `ResourceTable` + `Field`, lỗi hiển thị qua `errorMessage`.
- Mọi form cập nhật gửi kèm `version` (optimistic lock đợt C2) khi Backend hỗ trợ; response
  type thêm `version` vào `types/domain.ts`.
- Chuẩn hoá phân trang 5/10/20: bỏ các chỗ đang tải `list(0, 100)` (Donation, History,
  PopulationChange, UtilityBill, VehicleFee, Vehicle) — chuyển sang `fetchAllPages`
  (dropdown) hoặc `usePagedList` (trang danh sách).
- Đưa việc đọc roles từ JWT vào `AuthContext` dùng chung (thay hack `jwtRoles()` riêng
  trong VehiclePage), làm tiền đề cho menu/route theo vai trò ở đợt cuối.
- Mỗi đợt kết thúc bằng cổng kiểm thử: frontend `npm test` + `npm run build` xanh, backend
  `./gradlew cleanTest test` vẫn xanh (regression, không sửa code), kèm test mới cho hành vi
  vừa thêm.

## Hiện trạng tóm tắt

### Thiếu toàn bộ module (không có trang, route và service)

| Mảng Backend | UC | Tình trạng Frontend |
|---|---|---|
| Căn hộ & chủ sở hữu (`/apartments`, owners add/update/end/replace, `/{id}/detail`) | UC010–013 | Không có `apartment.service`; chỉ có thống kê căn hộ theo tiêu chí. Số căn trên trang Hộ đang nhập dạng text tự do |
| Vòng đời Đợt thu (tạo nháp kèm cấu hình loại/giá, preview + skipped, sửa nháp, phát hành, đóng, huỷ nháp, thay thế đợt) | UC033/034 | `FeeManagementPage` vẫn tạo FeeCollection thủ công từng khoản và đánh dấu đã nộp trực tiếp — đi đường vòng qua mô hình đợt thu. `feeBatchService` chỉ có `list()` để chọn đợt xem tình trạng nộp |
| Hoá đơn (ứng viên a/b/c, lập, huỷ, chi tiết gồm khoản chưa lập hoá đơn + đóng góp/QR gần nhất + lịch sử huỷ) | UC039/040 | Không có service/trang hoá đơn |
| Ghi nhận nộp theo hoá đơn (`POST /payments/cash`, huỷ ghi nhận kèm lý do) | UC041/044 | Không có; trang Fees đánh dấu nộp thẳng trên FeeCollection |
| Thanh toán QR (tạo QR theo khoản đã chọn, xác nhận callback) | UC042 | Không có; trang Payment Status chỉ hiển thị đọc các QR chưa chốt |
| Quản lý vị trí gửi xe (tạo/sửa/ngừng dùng, lọc mã/occupied, xe đang gắn) | UC049/050 | Chỉ có `parkingSlotService.listFree()` để đổ dropdown ở VehiclePage (`vehicle.service.ts:16`) |
| Loại đóng góp | UC029–031 | Không có service/trang riêng |
| Thống kê NV07 (theo hộ UC057, theo loại UC058, đóng góp UC060, gửi xe UC061, danh sách quá hạn UC062) | UC057–062 | Chỉ có một phần đếm hộ UC059 trên trang Payment Status; `Nv01StatisticsPage` chỉ làm UC004/014 |
| Hồ sơ cư trú (xem trước + kết xuất CSV/PRINT, phân trang) | UC015 | Không có |
| Thông báo & khiếu nại (gửi/tra cứu/thu hồi; tạo/tiếp nhận/xử lý) | UC051–056 | Không có bất kỳ code Frontend nào (báo cáo 001 cũng tự ghi "bước xem trước rồi gửi là UI chưa nối") |
| Tự phục vụ cư dân: đóng góp của hộ mình (`/resident/donations`), đăng ký/sửa/huỷ xe, gắn vị trí | UC043/047/048 | `DonationPage` là trang của BQT; VehiclePage chế độ cư dân chỉ xem `/my-search` (đọc) |
| Hồ sơ cá nhân & đổi mật khẩu (`POST /auth/profile`, `/auth/change-password`) | UC022/023 | `auth.service.ts` không có hai hàm này; Layout chỉ có nút Log out |

### Có trang nhưng thiếu thao tác nghiệp vụ

- **FeeType / DonationCampaign:** thiếu `stop-applying` (loại khoản thu), thiếu mở/đóng/huỷ
  soạn đợt đóng góp.
- **Donation (BQT):** thiếu đăng ký theo đợt, ghi nhận đã nộp (`/{id}/pay`), huỷ đăng ký,
  danh sách đã đăng ký chưa nộp (`registered-unpaid`).
- **Vehicle (BQT):** thiếu xác minh, ngừng gửi, huỷ đăng ký, gắn/gỡ vị trí gửi; thiếu lọc
  nâng cao của UC046 (theo hộ/số căn/chủ hộ, từ khoá biển có validate) và endpoint chi tiết
  theo phạm vi.
- **Household:** form tạo hộ vẫn dùng luồng cũ (nhập số căn text) thay vì chọn căn hộ trống
  từ danh mục + chủ hộ mới/hồ sơ có sẵn (UC007); nút sửa gửi payload toàn hộ trong khi
  `PUT /households/{id}` chỉ nhận liên lạc (UC008); thiếu đổi chủ hộ và kết thúc hộ.
- **Resident:** thiếu lọc mới (số căn, họ tên không dấu, SĐT, phạm vi đang cư trú, trạng
  thái cư trú) và chi tiết `/{id}/detail` kèm lịch sử biến động (UC001/002).
- **User:** thiếu toàn bộ vòng đời tài khoản cư dân — xem trước hồ sơ, tạo tài khoản cư
  dân, kích hoạt (kèm xác minh trực tiếp), từ chối, khoá/mở khoá/huỷ kèm lý do; `updateRoles`
  đã có trong service nhưng chưa có nút trên UI.
- **PopulationChange:** thiếu gia hạn tạm trú (`extend-temporary-residence`) và hai trường
  xử lý chủ hộ khi chuyển đi/mất (`newHeadResidentId`/`endHousehold`) — ghi nhận mất của chủ
  hộ qua UI sẽ bị Backend chặn.
- **UtilityBill / VehicleFee:** thiếu truy vấn theo hộ/tháng và theo xe/tháng; VehicleFee
  thiếu sửa (`PUT /vehicle-fees/{id}`).
- **History:** có lọc theo entity/action type nhưng không có drill-down theo từng bản ghi
  (service `listByEntity` không được dùng) và bảng thiếu cột `details`/người thực hiện.

### Sai lệch phải sửa ngay (đang hỏng thật)

1. **Biến động nhân khẩu gọi endpoint đã bỏ:** `populationChange.service.ts` gọi
   `GET /population-changes/pending`, `POST /{id}/approve|reject`, `PUT/DELETE
   /population-changes/{id}` — Backend không còn các endpoint này (chỉ tạo + gia hạn + đọc).
   Nút Approve/Reject trên `PopulationChangePage` luôn lỗi, và `DashboardPage` tải
   `pending()` trong `Promise.all` nên cả dashboard có thể đổ theo. Thông báo "awaiting
   approval" trên trang cũng trái SRS (biến động hiệu lực ngay).
2. **VehiclePage nút "Toggle active"** gọi `PATCH /vehicles/{id}/toggle-status` — endpoint
   không tồn tại (thay bằng verify/stop-sending/cancel-registration).
3. **Đăng ký tự khai:** `RegisterPage`/`RegisterRequest` chỉ có 4 trường, thiếu SĐT/năm
   sinh/số căn mà Backend bắt buộc (`AuthService.register`), nên đăng ký qua UI sẽ bị từ chối.
4. **Tạo đợt đóng góp:** form thiếu trường Loại đóng góp (`donationTypeId` là bắt buộc ở
   Backend từ UC037), tạo mới qua UI sẽ lỗi validate.

### Nhận xét ngang (cross-cutting)

- **Chưa dùng optimistic lock:** Frontend không gửi `version` ở bất kỳ form nào và
  `types/domain.ts` thiếu trường `version`/`lockKind`/`lastActivatedAt` của hầu hết entity —
  xung đột 409 chỉ hiện thông báo lỗi chung, không có luồng tải lại. (Trường hợp xử lý tốt
  duy nhất là cảnh báo biển lịch sử `PLATE_HISTORY_WARNING` ở VehiclePage.)
- **Phân quyền giao diện:** Layout liệt kê toàn bộ menu cho mọi tài khoản đăng nhập; cư dân
  vào các trang ADMIN sẽ gặp 403. Ngoại lệ duy nhất là VehiclePage tự giải mã JWT để nhận
  diện cư dân.
- **Chưa khai thác các detail endpoint đợt B1** (`/{id}/detail` của
  resident/household/apartment/fee-type/donation-type) và các response mở rộng (preview
  `skipped`, hoá đơn chi tiết, `recordedAt` đóng góp).

### Phần đã làm tốt

CRUD hộ/cư dân cơ bản, phí hoá đơn tiện ích/phí xe, xác nhận số tiền đóng góp (UC043), cảnh
báo biển + vị trí tuỳ chọn khi đăng ký xe (UC047), tra cứu tình trạng nộp theo đợt kèm đếm hộ
có kiểm ngày chốt (UC045/059), thống kê NV01, đặt lại mật khẩu kèm xác minh trực tiếp
(UC025), lịch sử ghi vết cơ bản.

---

## Đợt FE-1 — Sửa hỏng (P0, làm ngay, độc lập)

| Hạng mục | Việc cần làm |
|---|---|
| PopulationChange | Xoá các lời gọi chết trong `populationChange.service.ts`: `pending()`, `approve()`, `reject()`, `update()` (PUT), `remove()` (DELETE) — Backend chỉ còn `POST /`, `POST /extend-temporary-residence`, các GET. Trang PopulationChange bỏ nút Approve/Reject và checkbox "Pending only", sửa thông báo "awaiting approval" → hiệu lực ngay. `DashboardPage` bỏ `pending()` khỏi `Promise.all`, thay bằng đếm qua `list()` + lọc `isApproved` phía client |
| Vehicle | Gỡ nút "Toggle active" gọi `PATCH /vehicles/{id}/toggle-status` (không tồn tại); tạm ẩn thao tác này tới Đợt FE-4 (nơi thay bằng verify/stop-sending/huỷ đăng ký đúng endpoint) |
| Đăng ký tự khai (UC021) | `RegisterPage` + `RegisterRequest` bổ sung **số điện thoại, năm sinh, số căn** (Backend bắt buộc); cân nhắc hiện ô `captchaToken` khi cấu hình bật (mặc định ẩn nếu chưa cấu hình) |
| Đợt đóng góp (UC037) | `DonationCampaignPage` + `DonationCampaignRequest` bổ sung **Loại đóng góp bắt buộc**: dropdown lấy từ `/donation-types` (lọc `active`), gửi `donationTypeId` cả khi tạo và sửa |

**Tiêu chí xong:** đăng ký qua UI thành công; tạo đợt đóng góp qua UI không còn lỗi validate;
Dashboard và PopulationChange không còn lời gọi 404 (có test regression khẳng định service
không gọi các path cũ).

## Đợt FE-2 — Đường tiền NV03/NV04 (quan trọng nhất)

1. **FeeBatch (mới):** thêm `feeBatch.service.ts` + trang `/fee-batches`:
   - Tạo/sửa nháp: tên, mô tả, kỳ (YearMonth), hạn nộp; danh sách loại kèm cấu hình động
     theo cách tính — `unitPriceVnd` (PER_AREA), `motorbikePriceVnd`/`carPriceVnd`
     (PER_VEHICLE), bảng `onBehalfAmounts` theo từng hộ (COLLECTION_ON_BEHALF).
   - Xem trước phát hành: hiển thị `rows`, `conflicts` và **`skipped` kèm lý do** từng
     hộ/loại không sinh khoản.
   - Hành động vòng đời: phát hành, đóng, huỷ nháp, thay thế đợt; sửa nháp gửi `version`.
   - FeeType: thêm nút **Ngừng áp dụng** (`stop-applying`) thay cho Delete thuần; form sửa
     gửi `version`.
   - Sau khi có FeeBatch: gỡ form tạo FeeCollection thủ công trên `FeeManagementPage` (giữ
     xem danh sách), chuyển "đánh dấu đã nộp" sang luồng Payment ở mục 3.
2. **Invoice (mới):** `invoice.service.ts` + trang `/invoices`: màn hình lập hoá đơn theo
   đợt dùng endpoint ứng viên (3 khả năng a/b/c + lọc snapshot, gửi `batchVersion`); chi
   tiết hoá đơn hiển thị mục Khoản thu chưa lập hoá đơn, phần đóng góp của hộ kèm QR gần
   nhất, lịch sử huỷ (chỉ BQT); huỷ hoá đơn bằng dialog lý do ≤500 ký tự + `version`.
3. **Payment/QR (mới):** trên chi tiết hoá đơn: **ghi nhận tiền mặt** chọn nhiều Khoản thu
   (`POST /payments/cash`), **huỷ ghi nhận** kèm lý do/mã hoàn; **tạo QR** cho hoá đơn với
   danh sách khoản đã chọn (và cho khoản đóng góp), hiển thị mã cổng/hạn 10 phút/trạng thái,
   nút xác nhận cho luồng người dùng đã đăng nhập (lưu ý: nhánh callback token của cổng
   **không** đưa vào trình duyệt). Trang Payment Status giữ vai trò đọc (UC045) như hiện tại.

**Tiêu chí xong:** toàn bộ vòng đời đợt thu → khoản thu → hoá đơn → nộp tiền mặt/QR thực
hiện được trên UI; test cho payload chọn khoản QR, preview-skipped, huỷ kèm version.

## Đợt FE-3 — NV01: Căn hộ, Hộ, Cư dân, Biến động, Hồ sơ cư trú

1. **Apartment (mới):** `apartment.service.ts` + trang `/apartments`: danh sách/lọc theo
   Backend, tạo căn hộ kèm **danh sách chủ sở hữu ban đầu** (thêm nhiều dòng, ngày hiệu lực
   chung), chi tiết gồm lịch sử sở hữu; sửa căn hộ, thêm/sửa/kết thúc/thay thế chủ sở hữu
   (đều kèm `version`).
2. **HouseholdPage làm lại theo UC007/008:** tạo hộ từ **căn hộ trống chọn từ danh mục**
   (gửi `apartmentId`, chọn chủ hộ là hồ sơ mới hoặc hồ sơ đã chuyển đi, ngày/lý do chuyển
   đến, liên lạc hộ); form sửa chuyển sang **chỉ liên lạc**
   (`UpdateHouseholdContactRequest` + `version`); thêm dialog **đổi chủ hộ** và **kết thúc
   hộ**; chi tiết dùng `/{id}/detail`.
3. **ResidentPage:** thêm lọc mới (số căn, họ tên, SĐT, phạm vi cư trú, trạng thái cư trú)
   thay tìm kiếm từ khoá cũ; thêm nút chi tiết `/{id}/detail` (khối hộ + lịch sử biến động
   phân trang); form sửa gửi `version`.
4. **PopulationChangePage:** thêm hành động **gia hạn tạm trú** (khi đủ điều kiện cửa sổ 15
   ngày, nhập ngày mới + `version`); khi ghi nhận Chuyển đi/Mất cho chủ hộ đang hiệu lực,
   hiện bắt buộc chọn **chủ hộ mới** hoặc **kết thúc hộ**; thêm lọc theo cư dân/hộ và xem
   chi tiết; bỏ hẳn mô hình duyệt cũ.
5. **ResidencyProfile (mới, UC015):** form phạm vi (ALL/APARTMENT/HOUSEHOLD/RESIDENT), kỳ,
   cơ quan/số văn bản, tuỳ chọn liên lạc/lý do; xem trước dạng khối lồng nhau; phân trang
   khối căn hộ; nút kết xuất **CSV và bản in PRINT** tải file (đi đường blob riêng, không
   qua `unwrap`).

**Tiêu chí xong:** tạo hộ đúng luồng từ căn hộ; chủ hộ mất/chuyển đi xử lý được trên UI;
kết xuất hồ sơ tải được cả hai định dạng.

## Đợt FE-4 — NV03 đóng góp + NV05 phương tiện/vị trí gửi

1. **DonationType (mới):** CRUD + ngừng áp dụng (`stop-applying`) + `version` — đồng thời là
   nguồn dữ liệu cho dropdown ở FE-1/FE-3.
2. **DonationCampaignPage:** thêm vòng đời **Mở / Đóng / Huỷ soạn**, hiển thị loại đóng góp,
   nhãn "đã đóng (hết thời gian)".
3. **DonationPage (BQT):** thêm đăng ký hộ vào đợt, **ghi nhận đã nộp tiền mặt**
   (`/{id}/pay`), huỷ đăng ký, và danh sách hộ đã đăng ký chưa nộp trong đợt kèm lọc số
   căn/chủ hộ.
4. **ParkingSlot (mới):** trang quản lý vị trí gửi — tạo/sửa/ngừng dùng, danh sách lọc theo
   mã/chỉ trống, trạng thái EMPTY/OCCUPIED/STOPPED, xem xe đang gắn (`/{id}/vehicle`).
5. **VehiclePage (BQT):** thay nút hỏng bằng các thao tác thật — **Xác minh** (duyệt/từ chối
   kèm lý do), **Ngừng gửi**, **Huỷ đăng ký**, **Gắn/Gỡ vị trí**; thêm lọc tra cứu UC046
   (trạng thái/loại/biển/số căn/chủ hộ) qua `/vehicles/search` thay tải trang 100; giữ luồng
   cảnh báo biển + xác nhận đã có; sửa gửi `version`.
6. **VehicleFee:** bổ sung sửa phí và truy vấn theo xe/tháng.

**Tiêu chí xong:** vòng đời xe từ đăng ký chờ → xác minh → gửi/gắn vị trí → ngừng/huỷ làm
được trên UI; đợt đóng góp mở/đóng được từ UI.

## Đợt FE-5 — NV02 tài khoản + NV06 thông báo/khiếu nại + NV07 thống kê

1. **Tài khoản cá nhân:** trang Profile: sửa SĐT/email (kèm mật khẩu hiện tại + `version`),
   đổi mật khẩu có ô **nhập lại mật khẩu mới**; `auth.service` bổ sung `profile`,
   `changePassword`.
2. **UserManagementPage:** thêm luồng tạo tài khoản cư dân (**xem trước hồ sơ** → tạo),
   **kích hoạt** (chọn hồ sơ + dấu hiệu xác minh IN_PERSON/PHONE), **từ chối/khoá/huỷ** bằng
   dialog nhập lý do, **mở khoá**, nút sửa vai trò (đã có service `updateRoles`); bảng hiển
   thị thêm `lockKind`, `lastActivatedAt`.
3. **Complaints (mới):** chế độ BQT (lọc trạng thái/loại/tiêu đề/khoảng thời gian/số
   căn/chủ hộ, Tiếp nhận, Xử lý kèm phản hồi) và chế độ cư dân (gửi mới, "của tôi", xem chi
   tiết).
4. **Notifications (mới):** BQT gửi thông báo (tiêu đề/nội dung/phạm vi + hộ/đợt tuỳ chọn,
   xem trước rồi gửi), danh sách/lọc và thu hồi; cư dân xem hộp thông báo của mình.
5. **Statistics NV07 (mới):** trang thống kê theo đợt thu — truy vấn theo hộ (UC057), tổng
   theo loại (UC058), đếm hộ (UC059, đã có một phần), danh sách quá hạn có ngày chốt
   (UC062); thống kê đóng góp (UC060: danh sách đợt có lọc + đào xuống dòng có `recordedAt`);
   thống kê gửi xe (UC061: tổng quan + đào xuống theo loại xe). Dùng lại pattern đã có của
   `Nv01StatisticsPage`.

**Tiêu chí xong:** BQT quản lý được toàn bộ vòng đời tài khoản/thông báo/khiếu nại trên UI;
cư dân gửi được khiếu nại và nhận thông báo; 6 thống kê NV07 xem được trên UI.

## Đợt FE-6 — Tự phục vụ cư dân + hoàn thiện ngang

1. **Đóng góp tự nguyện của cư dân:** trang riêng dùng `/resident/donations` (trạng thái
   theo đợt, đăng ký, sửa số tiền kèm `version`, huỷ đăng ký; giữ bước xác nhận số tiền như
   UC043 hiện tại trên trang BQT không thay thế trang này).
2. **Xe của cư dân:** mở rộng chế độ cư dân trong VehiclePage thành thao tác được: đăng ký
   xe, sửa đăng ký chờ, huỷ, ngừng gửi, chọn/gỡ vị trí gửi (kèm cảnh báo biển lịch sử).
3. **Phân quyền giao diện:** `AuthContext` bổ sung `roles`; Layout ẩn menu quản trị với cư
   dân, route ADMIN có guard riêng; bỏ giải mã JWT thủ công ở VehiclePage.
4. **Hoàn thiện:** xử lý lỗi 409 thống nhất (thông báo "dữ liệu đã bị thay đổi — tải lại" +
   tự reload danh sách); History thêm cột chi tiết/người thực hiện và liên kết tới trang chi
   tiết của entity; rà soát xoá toàn bộ lời gọi chết còn sót; đồng bộ `types/domain.ts` với
   các response mới.

**Tiêu chí xong:** cư dân dùng được toàn bộ kênh tự phục vụ; không còn menu/nút dẫn tới lỗi
403/404 ở vai trò thường; `grep` toàn bộ `frontend/src/services` không còn path nào không có
trong Backend.

---

## Kiểm thử & nghiệm thu cho từng đợt

- **Tự động:** thêm test component/service theo pattern hiện có (mock service, `userEvent`)
  cho: payload gửi đi, hiển thị trạng thái/lý do, dialog lý do, download export; chạy
  `npm test` + `npm run build`; chạy lại `./gradlew cleanTest test` để bảo chứng không vỡ
  Backend (dù không sửa Backend).
- **Thủ công (smoke theo UC):** mỗi UC ở mục "tiêu chí xong" có một kịch bản đi hết luồng
  trên UI bằng tài khoản BQT và (với UC của cư dân) tài khoản cư dân.
- **Nghiệm thu cuối:** đối chiếu bảng 62 UC — mỗi UC ghi rõ "đã có giao diện: route nào /
  service nào", cập nhật `00-bao-cao-tong-hop-62-uc.md` (thêm cột/trạng thái mức Frontend)
  và `docs/srs-implementation-branches.md` nếu còn duy trì.

## Thứ tự phụ thuộc & độ lớn

FE-1 độc lập (S) → FE-2 đường tiền (L, trọng tâm) → FE-3 NV01 (L; Apartment trước
Household) → FE-4 (M-L; DonationType nên làm trước hoặc cùng FE-1) → FE-5 (L) → FE-6 (M).
Tổng khối lượng ước tính lớn hơn toàn bộ các đợt Backend A–C cộng lại một phần vì số màn
hình mới khoảng 8 trang (FeeBatch, Invoice, Apartment, ParkingSlot, DonationType,
ResidencyProfile, Complaints, Notifications/Statistics) cộng với làm lại 4 trang cũ.

## Điểm cần chốt trước khi triển khai

1. **Giữ hay gỡ** form tạo FeeCollection thủ công trên trang Fees sau khi FeeBatch đi vào
   hoạt động (đề xuất: gỡ form tạo, giữ xem danh sách).
2. **Xác thực vai trò cư dân:** Backend `ResidentDonationController` yêu cầu role
   `RESIDENT`, trong khi tài khoản cư dân tạo ra hiện mang role `USER` — cần kiểm tra thực
   tế trước Đợt FE-6; nếu lệch thật thì phải xử lý ở Backend (ngoài phạm vi Frontend) trước
   khi làm trang cư dân.
3. QR trên Frontend chỉ làm luồng người dùng đã đăng nhập xác nhận; **không** nhập callback
   token của cổng vào trình duyệt.
