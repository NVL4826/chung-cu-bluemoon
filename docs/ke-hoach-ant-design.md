# Kế hoạch áp dụng Ant Design vào Frontend

- **Ngày lập:** 2026-12-14
- **Cơ sở:** đề xuất thay lớp trình bày tự viết (CSS + `ResourceTable`/`Field`, 29 trang) bằng
  Ant Design, giữ nguyên toàn bộ contract API/backend. Bản nháp thảo luận đã chốt hướng đi;
  tài liệu này là bản plan chính thức để triển khai theo đợt.
- **Phạm vi:** chỉ sửa `frontend/`. Backend giữ nguyên (kể cả `BearerTokenFilter`,
  cơ chế phiên hạn chế `restricted`, CORS). Payload gửi đi từ mọi form **không đổi**.
- **Trạng thái:** chưa triển khai — chờ duyệt.

## Nguyên tắc chung cho mọi đợt

- Giữ nguyên `services/*.service.ts` và hình dạng dữ liệu; AntD chỉ thay cách hiển thị/nhập liệu.
- Chuyển đổi **tăng dần theo trang**, không big-bang: nền dùng chung trước, trang đơn giản
  trước, các trang nghiệp vụ tiền (FeeBatch/Invoice/Payment) để cuối. Mỗi đợt commit/push riêng
  để quay lui từng phần độc lập được.
- Giữ nguyên **hành vi** đã chốt ở các đợt trước khi thay component chứa nó:
  - Điều hướng phiên hạn chế phải đổi mật khẩu: `LoginPage` tính từ token vừa nhận,
    `PrivateRoute` chặn mọi đường khác `/profile`, `Layout` chỉ hiện Profile khi restricted,
    lưới 403 ở `api.ts`, nhánh restricted trong `ProfilePage`.
  - Phân quyền giao diện theo roles (`isAdmin`/`isSuperAdmin` từ `AuthContext`):
    menu quản trị ẩn với cư dân, `AdminRoute` guard các route ADMIN.
  - Text giao diện không chứa mã tài liệu (UC###, NV01/NV07, SRS…).
- Mỗi đợt kết thúc bằng cổng kiểm thử: frontend `npm test` + `npm run build` xanh,
  backend `./gradlew cleanTest test` vẫn xanh (regression, dù không sửa backend),
  ghi nhận kích thước bundle sau `npm run build`.

## Hiện trạng tóm tắt

| Hạng mục | Hiện tại |
|---|---|
| Stack | React 19.3, Vite 8, TypeScript 7, Vitest 5 (jsdom), Node ≥ 26 |
| CSS tự viết | `frontend/src/index.css` 51 dòng (`.panel`, `.btn`, `.table`, `.form-grid`, `.field`, `error-box`…) |
| Component dùng chung | `ResourceTable` (20/29 trang), `Field`, `Layout` sidebar tự viết, `PrivateRoute`/`AdminRoute` |
| Test tự động | 144 test component/service (nhiều truy vấn theo label/button — chịu ảnh hưởng DOM mới của AntD) |
| Bundle | Build hiện đã có cảnh báo chunk > 500 kB (Vite/Rolldown) — AntD sẽ làm tăng thêm, phải đo và xử lý |
| Deploy | Frontend image = Node build → nginx phục vụ tĩnh + proxy `/api/v1`; AntD đi qua đúng đường này, không đổi hạ tầng |

## Điểm cần chốt trước khi triển khai

1. **Phiên bản AntD + tương thích React 19**: kiểm chứng ở đợt spike (AD-0) — nếu bản AntD
   đích dùng chưa khai báo React 19 trong `peerDependencies` thì dùng
   `@ant-design/v5-patch-for-react-19` kèm theo. Chốt version cụ thể sau spike.
2. **Ngôn ngữ giao diện**: giữ `en_US` (mặc định của AntD) như hiện tại để đợt chuyển đổi thuần
   về component; chuyển `vi_VN` (kèm `ConfigProvider` locale + dayjs locale) là đợt riêng nếu muốn.
3. **ProComponents** (`ProTable`/`ProForm`): **không** dùng ở giai đoạn đầu — core AntD đã đủ,
   giảm rủi ro; đánh giá lại sau khi các đợt chính ổn định.
4. **Lazy-load theo route** (`React.lazy`): quyết định sau khi đo bundle ở AD-0; nếu chunk tăng
   mạnh thì đưa vào ngay từ AD-1.

## Ánh xạ component hiện tại → AntD

| Hiện tại | AntD thay thế |
|---|---|
| `Layout` sidebar tự viết (`.sidebar`, `.nav-link`) | `Layout` + `Sider` + `Menu` (gọn xuống theo roles/restricted như hiện nay) |
| `.panel` + `page-title` | `Card` + `Typography.Title` |
| `Field` + `form-grid`, `required` thủ công | `Form` + `Form.Item` (rules) với `Input`, `Select`, `InputNumber`, `DatePicker`, `Switch`, `Checkbox` |
| `ResourceTable` | `Table` (phân trang 5/10/20, loading, empty state) — qua wrapper giữ nguyên props cũ ở AD-1 |
| Nút `.btn` / `.danger` / `.small` | `Button` (`type`, `danger`, `size`) |
| `error-box` / `success-box` | `Alert`; thông báo nhanh sau thao tác dùng `message` |
| Dialog lý do dạng panel inline (huỷ, từ chối, khoá…) | `Modal` |
| `badge` vai trò | `Tag` |
| Banner phiên hạn chế ở Profile | `Alert type="warning"` |
| `empty` (“No records yet.”) | `Table`/`Empty` |

Chiến lược giảm việc: ở AD-1 viết lại ruột của `ResourceTable`/`Field` bằng AntD nhưng **giữ
nguyên props API cũ** (`columns/rows/onEdit/onDelete/extraActions`; `label/children`) — các trang
đang dùng sẽ tự đổi giao diện mà chưa phải sửa từng trang; các đợt sau chuyển từng trang sang
dùng trực tiếp `Form`/`Table` và xoá wrapper khi không còn nơi dùng.

---

## Đợt AD-0 — Spike kiểm chứng (S)

| Hạng mục | Việc cần làm |
|---|---|
| Cài đặt | Thêm `antd`, `@ant-design/icons`, `dayjs` (và patch React 19 nếu cần theo chốt số 1); `main.tsx` bọc `ConfigProvider` (theme token: `colorPrimary`, `borderRadius`, font) + `<App>` của AntD cho `message`/`Modal` theo hook |
| Test env | Bổ sung mock môi trường jsdom mà AntD bắt buộc (`window.matchMedia`, `ResizeObserver`) vào `src/test/setup.ts` |
| Thử nghiệm | Chuyển **một trang nhỏ** (Login hoặc Profile) làm mẫu: đo thời gian build + kích thước bundle trước/sau, kiểm tra `Select`/`DatePicker` tương tác được trong test (`userEvent` + chờ dropdown portal) |
| Chốt | Ghi lại version/package chốt dùng, quyết định lazy-load route (chốt số 4), ước lượng lại các đợt sau |

**Tiêu chí xong:** ứng dụng build + test xanh với AntD gắn ở trang mẫu; có số đo bundle;
không vỡ hành vi login/phiên hạn chế ở trang mẫu.

## Đợt AD-1 — Nền dùng chung (M)

| Hạng mục | Việc cần làm |
|---|---|
| Layout | Thay `Layout.tsx` bằng AntD `Layout/Sider/Menu`; giữ nguyên logic ẩn menu quản trị theo `isAdmin`, chỉ hiện Profile khi restricted, giữ nút Log out và tên người dùng |
| Wrapper | Viết lại ruột `ResourceTable` (trên `Table` của AntD, phân trang 5/10/20, cuộn ngang trong panel thay tràn như hiện tại) và `Field` (trên `Form.Item`) giữ nguyên props cũ |
| Thông báo | `Alert`/`message` thay `error-box`/`success-box` ở các trang đã qua đợt này; banner restricted ở Profile thành `Alert type="warning"` |

**Tiêu chí xong:** toàn bộ trang dùng wrapper tự đổi giao diện; test cũ xanh (chỉ sửa locator
khi DOM đổi, không đổi assertion hành vi); route guard/phân quyền giữ nguyên như trước.

## Đợt AD-2 — Form chuẩn hoá các trang CRUD nhỏ (M–L)

Chuyển `form-grid` + `required` thủ công sang `Form` với rules trên từng trang, thứ tự từ đơn
giản đến nhiều trường: DonationType, ParkingSlot, VehicleFeeConfig, Login/Register/ForgotReset,
sau đó UserManagement (tạo tài khoản cư dân, dialog kích hoạt/lý do/vai trò), Profile (đổi mật
khẩu giữ nguyên ngữ nghĩa restricted), Complaints/Notifications (2 chế độ).

- `DatePicker` cho các trường ngày đang nhập text (`yyyy-MM`, ngày tháng); `InputNumber` cho tiền/số.
- Kiểm tra lỗi nằm ngay tại field (rules) thay vì chỉ error-box đầu trang; payload gửi đi giữ nguyên từng trường.
- Modal (`Modal` + `Form`) thay các panel dialog inline (lý do huỷ/từ chối/khoá, huỷ hoá đơn…).

**Tiêu chí xong:** các trang trong đợt dùng Form/Modal của AntD, payload test xanh như cũ,
không còn `required` thủ công rải rác trên các trang này.

## Đợt AD-3 — Bảng và thống kê (M)

Áp `Table` (phân trang 5/10/20, loading, empty, cột thao tác) cho: Population Statistics,
Fee & Parking Statistics (NV07 cũ), HouseholdPaymentStatus, History (giữ drill-down theo bản ghi
và liên kết sang trang entity), các danh sách còn lại chưa qua wrapper. `Statistic`/`Tag` cho
các thẻ số và nhãn trạng thái nơi phù hợp.

**Tiêu chí xong:** phân trang/lọc/drill-down hoạt động như cũ bằng component AntD;
test các trang thống kê xanh.

## Đợt AD-4 — Trang nghiệp vụ phức tạp (L)

Cuối cùng mới đụng các trang nặng nhất: FeeBatch (form cấu hình động theo cách tính),
Invoice (chọn khoản + payment/QR trong chi tiết hoá đơn), VehiclePage (2 chế độ BQT/cư dân,
cảnh báo biển lịch sử), DonationPage (đăng ký + xác nhận số tiền), Household/Resident/Apartment
các dialog đổi chủ hộ/kết thúc hộ. `Steps` chỉ dùng nếu luồng thật sự nhiều bước — không thêm
bước chỉ để trưng component.

**Tiêu chí xong:** toàn bộ vòng đời nghiệp vụ trên UI hoạt động như trước bằng AntD;
test payload/lifecycle của các trang này xanh; giữ nguyên luồng cảnh báo biển
`PLATE_HISTORY_WARNING` và xác nhận số tiền UC043.

## Đợt AD-5 — Dọn cuối và hoàn thiện (S–M)

- Xoá hẳn CSS tự viết còn sót trong `index.css` sau khi không còn trang dùng (chuyển hẳn sang
  theme token của AntD); rà soát không còn class `.btn/.panel/.table/.form-grid` tự định nghĩa.
- Lazy-load route nếu bundle vẫn phình (theo quyết định AD-0), kiểm tra lại kích thước bundle cuối.
- Rà soát hình ảnh từng trang trước/sau; đảm bảo không text giao diện nào chứa mã UC/NV/SRS.
- Chạy cổng đầy đủ: frontend test + build, backend regression, build thử image frontend Docker.

**Tiêu chí xong:** 29 trang đều trên AntD, không còn CSS tự viết, bundle trong ngưỡng đã chốt ở AD-0.

---

## Rủi ro và phân bổ

| Rủi ro | Ứng phó |
|---|---|
| AntD chưa khai React 19 → peer conflict/runtime lạ | Chốt ở AD-0 kèm patch nếu cần; không qua AD-1 khi spike chưa xanh |
| DOM của Select/Modal/Table là portal → hàng loạt test theo label/button phải sửa cách tương tác (ước tính có ~255 truy vấn như vậy trong test hiện tại) | Dựng helper truy vấn chung ở AD-1, sửa test theo đợt của từng trang; assertion hành vi (payload, điều hướng, hiển thị trạng thái) giữ nguyên |
| Bundle phình thêm (đã có cảnh báo > 500 kB) | Đo ở AD-0; lazy-load route nếu cần; không import thừa icon theo đường vòng |
| Hai hệ style cùng tồn tại trong lúc chuyển dở | Xoá class cũ theo từng trang ngay trong đợt của trang đó; AD-5 chốt sổ |
| Regression hành vi nhạy cảm (phiên restricted, phân quyền menu/route, cảnh báo biển, xác nhận tiền) | Các test của đúng hành vi đó (LoginPage, PrivateRoute, LayoutRoles, ProfilePage, VehiclePage*, DonationPage) là cổng bắt buộc xanh ở mọi đợt |

## Kiểm thử & nghiệm thu cho từng đợt

- **Tự động:** `npm test` + `npm run build` xanh sau mỗi đợt; backend `./gradlew cleanTest test`
  vẫn xanh (không sửa backend); ghi nhận dung lượng bundle từng đợt.
- **Đối chiếu:** mỗi trang chuyển xong kiểm tra hình ảnh trước/sau và luồng nghiệp vụ chính
  bằng tài khoản đúng vai trò (BQT/cư dân; riêng Profile/Login/PrivateRoute kiểm thêm nhánh restricted).
- **Nghiệm thu cuối:** bảng 62 UC đối chiếu lại mức Frontend (route/component AntD tương ứng
  từng UC), cập nhật `00-bao-cao-tong-hop-62-uc.md` nếu còn duy trì cột trạng thái Frontend.

## Thứ tự phụ thuộc & độ lớn

AD-0 spike (S) → AD-1 nền (M) → AD-2 form CRUD (M–L) → AD-3 bảng/thống kê (M) →
AD-4 nghiệp vụ phức tạp (L) → AD-5 dọn cuối (S–M). Tổng khối lượng ước tính tính bằng tuần
làm việc tập trung, trong đó phần lớn là sửa test tương tác theo DOM mới chứ không phải viết
trang mới. Mỗi đợt là một commit/push riêng trong repo 002 để dừng hoặc quay lui theo đợt được.
