# Hướng dẫn chạy & deploy Blue Moon

Dự án chỉ có **một cách chạy thử** (chạy local bằng mã nguồn) và **một cách deploy trực tiếp**
(Docker Compose). Không còn cách chạy "docker test" riêng — compose trong repo là bản deploy thật.

| Thành phần | Công nghệ | Cổng |
|---|---|---|
| Frontend | React 19 + Vite 8 (dev) / nginx (deploy) | `3000` khi chạy thử, `80` khi deploy (`HTTP_PORT`) |
| Backend | Spring Boot, Java 25 | `8081` (khi deploy chỉ nghe trong mạng Docker, không mở ra máy chủ) |
| Cơ sở dữ liệu | MySQL 8.4 | `3306` (khi deploy chỉ bind `127.0.0.1` trên máy chủ) |

Kiến trúc khi deploy:

```
Trình duyệt ──► frontend (nginx :80) ──► /              bản build tĩnh của SPA
                                   └──► /api/v1, /graphql ──► backend:8081 ──► mysql:3306 (volume mysql-data)
```

Nhờ nginx proxy cùng origin nên frontend không cần biết địa chỉ backend (bản build dùng
`VITE_API_BASE_URL=/api/v1` tương đối) và không vướng CORS.

## Yêu cầu tiên quyết

- **Chạy thử**: JDK 17+ để chạy Gradle (toolchain tự tải Temurin 25 ở lần build đầu) và Node.js ≥ 26.
- **Deploy**: Docker Engine + Docker Compose (plugin `docker compose`). Không cần cài Java/Node/MySQL trên máy chủ.

Kiểm tra nhanh:

```bash
java -version   # chỉ cho cách chạy thử
node -v         # chỉ cho cách chạy thử, phải >= 26
docker compose version
```

## Biến môi trường

| Biến | Ý nghĩa | Bắt buộc |
|---|---|---|
| `JWT_SECRET` | Khoá ký JWT, tối thiểu 64 ký tự (`openssl rand -hex 40`) | Deploy; chạy thử với MySQL |
| `MYSQL_ROOT_PASSWORD` | Mật khẩu root MySQL trong compose | Deploy |
| `BOOTSTRAP_ADMIN_USERNAME` / `BOOTSTRAP_ADMIN_PASSWORD` / `BOOTSTRAP_ADMIN_EMAIL` | Tạo tài khoản `SUPER_ADMIN` ở lần khởi động đầu khi DB chưa có root nào; mật khẩu bị bắt buộc đổi ở lần đăng nhập đầu và phải đạt chính sách mật khẩu (≥ 15 ký tự). Đặt thiếu/sai một trong ba giá trị khi chưa có root sẽ khiến backend dừng khởi động với thông báo nêu đúng biến. Để trống cả ba khi DB đã có root | Lần đầu |
| `DB_NAME`, `DB_PORT`, `HTTP_PORT` | Tên database / cổng MySQL (loopback) / cổng HTTP của frontend | Không |
| `CORS_ALLOWED_ORIGINS` | Origin được gọi tới API (phân tách bằng dấu phẩy). Để trống: backend cho phép mọi origin (fallback cho deploy same-origin qua nginx; khai tường minh để thu hẹp) | Không |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` | Gửi mail; để trống để tắt | Không |
| `JWT_EXPIRATION_MS`, `JAVA_OPTS` | Hạn token (ms) / tuỳ chọn JVM backend | Không |

## Cách chạy thử — local bằng mã nguồn

Hai terminal, không cần MySQL/Docker. Backend dùng H2 in-memory (profile `local`):
dữ liệu tạo lại từ đầu mỗi lần khởi động, chỉ để dùng thử.

Terminal 1 — backend (kèm tài khoản root để đăng nhập ngay lần đầu):

```bash
cd backend
export BOOTSTRAP_ADMIN_USERNAME=root.admin
export BOOTSTRAP_ADMIN_PASSWORD='MậtKhẩubootstrap123!'
export BOOTSTRAP_ADMIN_EMAIL=root@example.com
./gradlew bootRun --args='--spring.profiles.active=local'
```

Terminal 2 — frontend:

```bash
cd frontend
npm ci
npm run dev        # http://localhost:3000
```

Đăng nhập bằng `root.admin` / mật khẩu bootstrap ở trên và đổi mật khẩu ngay lần đầu
(phiên bị giới hạn cho tới khi đổi xong, đúng thiết kế). Dừng cả hai bằng `Ctrl+C`.
Backend sửa mã nguồn phải chạy lại `bootRun`; frontend tự tải lại (HMR).

## Cách deploy trực tiếp — Docker Compose

### 1. Điền cấu hình

```bash
cp .env.example .env
# Mở .env và điền: JWT_SECRET, MYSQL_ROOT_PASSWORD, BOOTSTRAP_ADMIN_*
openssl rand -hex 40   # gợi ý sinh JWT_SECRET (80 ký tự)
```

### 2. Build và khởi động

```bash
docker compose up -d --build
docker compose ps        # mysql, backend, frontend đều phải (healthy)
```

### 3. Kiểm tra

```bash
curl -s http://localhost/                                   # trang frontend (đổi cổng theo HTTP_PORT)
curl -s -X POST http://localhost/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"root.admin","password":"<mật khẩu bootstrap>"}'
docker compose logs backend | grep Bootstrap                # lần đầu: "created"; các lần sau: "already exists; bootstrap skipped"
```

Đăng nhập bằng tài khoản `SUPER_ADMIN` vừa bootstrap và **đổi mật khẩu ngay lần đầu**.

### 4. Vận hành thường ngày

| Việc | Lệnh |
|---|---|
| Xem log | `docker compose logs -f frontend backend mysql` |
| Khởi động lại | `docker compose restart` |
| Cập nhật bản mới | `git pull` rồi `docker compose up -d --build` |
| Dừng (giữ dữ liệu trong volume `mysql-data`) | `docker compose down` |
| Dừng và **xoá toàn bộ dữ liệu** | `docker compose down -v` |
| Sao lưu DB | `docker compose exec mysql mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" bluemoon_db > backup.sql` |

### 5. Đặt sau reverse proxy / TLS

Container frontend phục vụ HTTP thuần trên `HTTP_PORT`. Khi có domain thật, đặt thêm
reverse proxy TLS (Caddy, Nginx host, Cloudflare…) ở phía trước trỏ vào cổng này;
ứng dụng tự phục vụ đúng một origin nên không cần chỉnh CORS.

### Giới hạn đã biết

- Schema hiện do Hibernate (`ddl-auto: update`) quản lý thay vì công cụ migration.
  Trước khi nâng cấp backend thay đổi cấu trúc bảng, hãy sao lưu volume `mysql-data`
  (lệnh mysqldump ở trên) và kiểm thử trên môi trường thử trước.
- Đây là deploy một máy chủ bằng Compose; muốn mở rộng nhiều máy cần nền tảng
  container orchestration và MySQL sẵn quản lý (managed) ở tầng trên.

## Kiểm thử

```bash
cd backend && ./gradlew test
cd frontend && npm run build && npm test
```

## Xử lý lỗi thường gặp

| Triệu chứng | Nguyên nhân | Khắc phục |
|---|---|---|
| `JWT_SECRET is required` / `MYSQL_ROOT_PASSWORD is required` khi chạy compose | Chưa tạo `.env` hoặc để trống | `cp .env.example .env` và điền giá trị thật |
| `failed to connect to the docker API` | Docker daemon chưa chạy | Khởi động Docker Engine (`sudo systemctl start docker` trên Linux) |
| `permission denied` khi gọi Docker | Tài khoản chưa thuộc group `docker` | Thêm vào group `docker`, đăng xuất và đăng nhập lại |
| Cổng `80`/`8081`/`3306` đã bị chiếm | Tiến trình khác đang dùng | Đổi `HTTP_PORT`/`DB_PORT` trong `.env`; backend (8081) không mở ra máy chủ khi deploy |
| Container `backend` không `healthy` (thoát/lặp khởi động) | Xem log khởi động | `docker compose logs backend`. Lưu ý `JWT_SECRET` dưới 64 ký tự sẽ bị backend từ chối **ngay lúc khởi động** với thông báo `JWT_SECRET must be at least 64 characters...` — đặt lại secret dài hơn (`openssl rand -hex 40`) rồi khởi động lại |
| MySQL không `healthy` | Sai `MYSQL_ROOT_PASSWORD` khi volume đã có dữ liệu | Mật khẩu trong `.env` phải khớp mật khẩu lúc volume được tạo lần đầu |
| Đăng nhập root lần đầu không được | Chưa điền `BOOTSTRAP_ADMIN_*` ở lần khởi động đầu khi DB trống (backend chỉ cảnh báo, không tạo root) | Điền đủ ba biến rồi `docker compose up -d --build`; hoặc tạo root bằng cách đăng nhập lần đầu sau khi đã có tài khoản qua quy trình quản trị |
| Backend dừng khởi động kèm `BOOTSTRAP_ADMIN_PASSWORD does not meet...` (hoặc nêu `BOOTSTRAP_ADMIN_USERNAME`/`EMAIL`) | DB chưa có SUPER_ADMIN nhưng env bootstrap đặt thiếu/sai/chưa đạt chính sách mật khẩu (≥ 15 ký tự, không chứa username) | Sửa đúng biến được nêu trong log (`docker compose logs backend`), khởi động lại. Đã có root thì mọi giá trị bootstrap đều bị bỏ qua |
| `EBADENGINE`, `Required: >=26` khi chạy thử frontend | Node.js dưới 26 | Nâng Node.js lên 26 |
| Frontend mở trang trắng / lỗi API khi chạy thử | Backend chưa chạy ở `localhost:8081` | Khởi động backend trước, kiểm tra `curl http://localhost:8081/api/v1/auth/validate?token=x` |
