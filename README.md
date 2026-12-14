# Blue Moon — Quản lý chung cư

Ứng dụng web quản lý chung cư: hộ gia đình, cư dân, thay đổi nhân khẩu, thu phí, hóa đơn điện nước, phương tiện, quyên góp, người dùng và lịch sử kiểm toán.

- Backend: Spring Boot, REST và GraphQL tại `/graphql`, cổng `8081`.
- Frontend: React + TypeScript, cổng `3000`.
- Cơ sở dữ liệu: MySQL 8.4. Môi trường phát triển có thể dùng H2 in-memory.

## Yêu cầu

- Java 25 trở lên. Gradle tự tải Temurin 25 qua foojay nếu máy chưa có.
- Node.js 26 trở lên.
- MySQL 8.4: chỉ cần khi chạy backend với MySQL trực tiếp. Không cần khi dùng Docker Compose hoặc profile `local`.

## Chạy bằng Docker Compose

Chạy backend + MySQL bằng Docker, không cần cài Java/MySQL trên máy.

```bash
export JWT_SECRET='<ít nhất 64 ký tự>'
docker compose up --build
```

- `JWT_SECRET` là bắt buộc.
- `MYSQL_ROOT_PASSWORD` mặc định là `root`, database là `bluemoon_db` tại `localhost:3306`.
- Dịch vụ MySQL trong compose **không có volume**: dữ liệu bị mất khi xóa container. Không dùng cấu hình này cho dữ liệu thật.
- Dừng dịch vụ: `docker compose down`.

## Chạy local

Backend với H2 in-memory, chạy thử nhanh không cần MySQL:

```bash
cd backend
./gradlew bootRun --args='--spring.profiles.active=local'
```

H2 Console: `http://localhost:8081/h2-console`. Profile này dùng secret mẫu chỉ cho phát triển; không dùng ngoài môi trường local.

Backend với MySQL, dùng khi phát triển với MySQL thật:

```bash
cd backend
export JWT_SECRET='<ít nhất 64 ký tự>'
./gradlew bootRun
```

Frontend, dùng khi phát triển giao diện:

```bash
cd frontend
npm install
npm run dev
```

Truy cập `http://localhost:3000`.

## Chạy dự án

Xem hướng dẫn đầy đủ tại [HUONG-DAN-CHAY.md](HUONG-DAN-CHAY.md).

## Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `JWT_SECRET` | Khóa ký token JWT, tối thiểu 64 ký tự. Bắt buộc trừ profile `local`. | — |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | Kết nối MySQL | `jdbc:mysql://localhost:3306/bluemoon_db`, `root`, rỗng |
| `JWT_EXPIRATION_MS` | Thời hạn token (ms) | `86400000` |
| `PORT` | Cổng backend | `8081` |
| `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD` | Gửi mail; không đặt thì tắt tính năng mail | — |
| `MYSQL_ROOT_PASSWORD` | Mật khẩu MySQL của compose | `root` |

Không lưu thông tin đăng nhập trong mã nguồn; cấu hình nằm tại `backend/src/main/resources/application.yml`.

## Kiểm thử

```bash
cd backend && ./gradlew test
cd frontend && npm run build && npm test
```

Mô tả phạm vi kiểm thử: xem `Testing.md`.

## Lưu ý phát triển

VS Code cần extension **TypeScript 7** (`TypeScriptTeam.native-preview`) để bộ kiểm tra kiểu khớp với `tsc` 7.0.2 dùng trong CI.
