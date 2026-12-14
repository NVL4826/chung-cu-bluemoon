# Các nhánh lấp lỗ trống so với SRS (theo `../001-bluemoon-analysis-design/00-doi-chieu-code-002_draft.md`)

Quy trình: mỗi đợt một nhánh `srs/*` trồng trên nhánh đợt trước (stacked), viết code + test, đạt `backend ./gradlew test` mới chuyển đợt tiếp. Merge vào `main` sau khi toàn bộ đợt đạt; thứ tự merge giữ đúng thứ tự đợt vì các đợt sau dựa trên nền đợt trước.

| Đợt | Nhánh | Phạm vi | Trạng thái |
|---|---|---|---|
| 1 | `srs/nv01-apartment-residency` | NV01: Căn hộ/Chủ sở hữu theo thời kỳ (UC010–013), trạng thái hộ, liên lạc 9–11 số/email ≤254 (UC003), suy trạng thái cư trú + hai loại kết thúc tạm trú/tạm vắng (UC009), kết thúc hộ (UC008) | Đã triển khai đợt đầu: entity/service/controller Căn hộ + Ownership, `ContactValidator`, `ResidencyService.derive`, `Household.status/ended*`, `Resident.phoneNumber/email`, `POST /households/{id}/end`; test `SrsNv01Test` (9 test) + toàn bộ test cũ đạt |
| 2 | `srs/nv02-account-security` | NV02: trạng thái tài khoản/gắn hồ sơ/phải đổi mật khẩu/bộ đếm sai (BR-NV02-07/08/09), UC017–025, phân quyền endpoint theo vai trò | Đã triển khai: `AccountStatus/Source`, `PasswordPolicy` (≥15, NFC, chặn phổ biến/ngữ cảnh, chờ tăng dần tới 1 giờ, 30 lần vô hiệu), `UsernameValidator` 4–30, đăng nhập kiểm cư trú + phiên hạn chế, thu hồi phiên bằng `tokenVersion` (logout/khóa/hủy/đặt lại/đổi mật khẩu), UC018 tạo tài khoản cư dân mật khẩu hệ thống sinh, UC019 kích hoạt đối chiếu tự khai/từ chối có lý do, UC020 khóa/mở/hủy mềm, UC022 hồ sơ cá nhân (đổi email cần mật khẩu hiện tại, 5 lần sai kết thúc phiên), UC023 đổi mật khẩu, UC024 lọc trạng thái/nguồn, UC025 BQT đặt lại; `@PreAuthorize ADMIN` cho controller quản trị; test `SrsNv02Test` + toàn bộ test cũ đạt |
| 3 | `srs/nv03-fee-batches` | NV03: Đợt thu + cấu hình loại trong đợt + snapshot/vô hiệu, tách Loại đóng góp, trạng thái đăng ký đóng góp | Đã triển khai: `FeeBatch/FeeBatchType` (soạn → xem trước căn cứ + kiểm trùng → phát hành snapshot số căn/chủ hộ/diện tích, làm tròn đồng, trần 10tr/m² + 100tr, khoản 0₫ không sinh; đóng/hủy soạn tách bạch; thay thế vô hiệu khoản chưa nộp) trên nền `FeeCollection.feeBatch/voided/dueDate/snapshot*`; `FeeType.active` ngừng áp dụng; `DonationType` riêng + `DonationCampaign.status` soạn/mở/đóng theo UC038; `Donation.registrationStatus` đăng ký/đã nộp/đã hủy (UC043/044, đợt đã đóng vẫn nộp tiếp đã đăng ký); test `SrsNv03Test` + toàn bộ test cũ đạt |
| 4 | `srs/nv04-invoice-payment-qr` | NV04: Hoá đơn, Ghi nhận nộp, giao dịch QR 10 phút + "cần xử lý" | Đã triển khai: `Invoice` (một hoá đơn chưa huỷ/hộ/đợt, lập lại sau huỷ, huỷ có lý do + khóa khi còn ghi nhận hiệu lực/QR chưa kết thúc), `PaymentRecord/PaymentItem` (nộp tiền mặt đúng khoản đã chọn, không lưu thực nhận khác tổng; hủy ghi nhận giữ vết, QR cần xác nhận hoàn + mã giao dịch), `QrTransaction` hạn 10 phút một giao dịch chờ/hóa đơn-khoản đóng góp với bảng quyết định ba biến → APPLIED/FAILED/EXPIRED/NEEDS_PROCESSING/NEEDS_REFUND/REFUNDED; test `SrsNv04Test` + toàn bộ test cũ đạt |
| 5 | `srs/nv05-vehicle-parking` | NV05: trạng thái phương tiện 4 mức, Vị trí gửi xe 1-1, chuẩn hoá biển, nối phí xe vào NV03 | Đang thực hiện |
| 6 | `srs/nv06-notifications-complaints` | NV06: Thông báo trong hệ thống (snapshot người nhận lúc gửi), Khiếu nại/đề xuất 3 trạng thái | Chờ đợt 5 |
| 7 | `srs/nv07-statistics` | NV07: thống kê đúng định nghĩa trên nền đợt (UC057–062), hồ sơ cung cấp UC015 | Chờ đợt 6 |

## Ghi chú đợt 1 (NV01)

- Giữ tương thích ngược: `Household.apartmentNumber/ownerName` dạng text cũ vẫn tồn tại song song với danh mục Căn hộ mới; dữ liệu cũ không có căn hộ gắn (`apartment` nullable).
- Luồng duyệt pending/approve của biến động chưa gỡ trong đợt này (thuộc phạm vi UC009 đầy đủ, xử lý khi làm sâu UC009); đợt này thêm hai loại kết thúc và hàm suy trạng thái.
- `DELETE` hộ/cân dân vẫn giữ hành vi cũ để không phá test hiện có; kết thúc hộ nghiệp vụ qua `POST /households/{id}/end` (đã có).
- Frontend chưa nối trang Căn hộ trong đợt này; backend API + test là phạm vi đợt. Nối UI ở đợt tích hợp cuối nếu cần.

## Ghi chú đợt 2 (NV02)

- Luồng forgot/reset qua email được giữ tương thích nhưng **đã siết** (mã băm SHA-256, hết hạn 15 phút, tối đa 5 lần thử, chính sách mật khẩu, thu hồi phiên); SRS UC025 chốt không có luồng tự khôi phục — việc gỡ hẳn để quyết ở đợt tích hợp/frontend.
- Hạn phiên không thao tác 30 phút (BR-NV02-09) hiện thực thi phía client sẽ bổ sung khi nối UI; phía server có trần token theo cấu hình `JWT_EXPIRATION_MS` và thu hồi bằng `tokenVersion`.
- Endpoint legacy `POST /users` (BQT tạo user kèm mật khẩu) giữ cho tài khoản quản trị/hệ thống; tài khoản cư dân phải qua `POST /users/resident-accounts` (UC018).
