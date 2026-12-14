# Blue Moon — Quản lý chung cư

Ứng dụng web quản lý chung cư: hộ gia đình, cư dân, thay đổi nhân khẩu, thu phí, hoá đơn,
đóng góp, phương tiện/vị trí gửi, thông báo, khiếu nại, tài khoản và lịch sử kiểm toán.

- Backend: Spring Boot (REST `/api/v1`, GraphQL `/graphql`), Java 25.
- Frontend: React + TypeScript + Vite.
- Cơ sở dữ liệu: MySQL 8.4 (hoặc H2 in-memory khi chạy thử local).

## Chạy thử (local)

Không cần Docker/MySQL — backend H2 in-memory + frontend Vite dev server:

```bash
# Terminal 1 — backend kèm tài khoản SUPER_ADMIN bootstrap để đăng nhập lần đầu
cd backend
export BOOTSTRAP_ADMIN_USERNAME=root.admin
export BOOTSTRAP_ADMIN_PASSWORD='MậtKhẩubootstrap123!'
export BOOTSTRAP_ADMIN_EMAIL=root@example.com
./gradlew bootRun --args='--spring.profiles.active=local'

# Terminal 2 — frontend tại http://localhost:3000
cd frontend && npm ci && npm run dev
```

Đăng nhập bằng `root.admin` và đổi mật khẩu ngay lần đầu. Dữ liệu H2 mất khi tắt backend.

## Deploy trực tiếp (Docker Compose)

```bash
cp .env.example .env   # điền JWT_SECRET, MYSQL_ROOT_PASSWORD, BOOTSTRAP_ADMIN_*
docker compose up -d --build
docker compose ps      # cả ba dịch vụ healthy là xong
```

Compose gồm MySQL (volume `mysql-data` bền vững), backend (người dùng không phải root,
chỉ nghe trong mạng Docker) và frontend nginx phục vụ bản build tĩnh + proxy `/api/v1`
cùng origin. Chi tiết biến môi trường, vận hành, sao lưu và xử lý lỗi:
**[docs/HUONG-DAN-CHAY.md](docs/HUONG-DAN-CHAY.md)**.

## Kiểm thử

```bash
cd backend && ./gradlew test
cd frontend && npm run build && npm test
```

Phạm vi kiểm thử: xem [docs/Testing.md](docs/Testing.md). Tài liệu thiết kế/phân tích nằm ở
repo ngang hàng `../001-bluemoon-analysis-design/`.

## Lưu ý phát triển

VS Code cần extension **TypeScript 7** (`TypeScriptTeam.native-preview`) để bộ kiểm tra kiểu
khớp với `tsc` dùng khi build frontend.
