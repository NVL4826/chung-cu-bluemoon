# Hướng dẫn chạy dự án Blue Moon

## 1. Tổng quan

| Thành phần | Công nghệ | Cổng mặc định |
|---|---|---|
| Backend | Spring Boot 4.2, Java 25 | `8081` |
| Frontend | React 19, Vite 8 | `3000` (dev), `4173` (preview) |
| Cơ sở dữ liệu | MySQL 8.4 | `3306` |

Backend cung cấp REST (`/api/v1`) và GraphQL (`/graphql`). Frontend mặc định gọi backend tại `http://localhost:8081/api/v1`; ghi đè bằng biến `VITE_API_BASE_URL` nếu backend ở địa chỉ khác.

Có ba cách chạy. Khuyến nghị dùng **cách 2** khi phát triển và **cách 1** khi cần môi trường đầy đủ, sạch.

## 2. Yêu cầu tiên quyết

Kiểm tra phiên bản đã cài:

```bash
node -v          # phải >= v26
java -version    # khuyến nghị >= 17 để khởi động Gradle
docker-compose --version
```

- **Node.js >= 26**: bắt buộc, `package.json` khai báo `engines.node >= 26`.
- **Java**: máy chỉ cần JDK 17 trở lên để chạy Gradle. Khi build, Gradle toolchain tự tải Temurin 25 (qua foojay resolver trong `backend/settings.gradle`) — lần đầu chạy sẽ lâu hơn bình thường. Để chạy trực tiếp file jar production ở mục 6 thì máy phải có **JDK 25**.
- **Docker Engine + Docker Compose**: chỉ cần cho Cách 1 và Cách 2. Trên Arch Linux:

  ```bash
  sudo pacman -S docker          # máy này đã có docker-compose 5.8.1, không cần cài lại
  sudo systemctl enable --now docker
  sudo usermod -aG docker $USER  # đăng xuất và đăng nhập lại để nhận quyền
  docker ps                      # kiểm tra kết nối daemon
  ```

  Lệnh trong tài liệu này dùng `docker-compose` (binary trên Arch). Máy khác dùng `docker compose` nếu có plugin Docker CLI.

## 3. Biến môi trường

Biến bắt buộc khi chạy backend với MySQL:

```bash
export JWT_SECRET="$(openssl rand -hex 40)"   # 80 ký tự, tối thiểu 64
```

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `JWT_SECRET` | Khóa ký JWT. Bắt buộc trừ profile `local`. | — |
| `DB_URL` | JDBC URL của MySQL | `jdbc:mysql://localhost:3306/bluemoon_db?createDatabaseIfNotExist=true` |
| `DB_USERNAME` / `DB_PASSWORD` | Tài khoản MySQL | `root` / rỗng |
| `JWT_EXPIRATION_MS` | Thời hạn token (ms) | `86400000` |
| `PORT` | Cổng backend | `8081` |
| `VITE_API_BASE_URL` | Địa chỉ backend cho frontend (đọc lúc build/dev) | `http://localhost:8081/api/v1` |
| `MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD` | Gửi mail. Không đặt thì tắt tính năng mail. | — |
| `MYSQL_ROOT_PASSWORD` | Mật khẩu root của MySQL trong compose | `root` |

## 4. Cách 1 — Toàn bộ bằng Docker Compose

Compose gồm MySQL và backend. Frontend không nằm trong compose, chạy riêng ở bước 4.3.

```bash
cd /home/nvlan/projects/bluemoon-ktpm
export JWT_SECRET="$(openssl rand -hex 40)"
docker-compose up --build
```

Lần đầu build mất vài phút (tải image Temurin 25, MySQL 8.4, build jar trong container). Theo dõi trạng thái:

```bash
docker-compose ps                       # mysql phải Healthy, backend Up
docker-compose logs -f backend          # Ctrl+C để thoát xem log
```

### 4.1. Chạy frontend

Mở terminal khác:

```bash
cd /home/nvlan/projects/bluemoon-ktpm/frontend
npm ci
npm run dev
```

Truy cập `http://localhost:3000`. Backend tại `http://localhost:8081`.

### 4.2. Kiểm tra nhanh bằng curl

```bash
# Login với body rỗng: kỳ vọng HTTP 401 (không phải 404/500)
curl -s -w '\nHTTP=%{http_code}\n' -X POST http://localhost:8081/api/v1/auth/login \
  -H 'Content-Type: application/json' -d '{}'
```

Đăng ký tài khoản rồi đăng nhập trên giao diện web để kiểm tra đầy đủ.

### 4.3. Dừng

```bash
docker-compose down      # dừng, giữ dữ liệu trong container MySQL
docker-compose down -v   # dừng và xóa dữ liệu
```

Lưu ý: MySQL trong compose **không có volume**. Xóa container (`down` kèm xóa container, hoặc `down -v`) là mất dữ liệu. Không dùng cấu hình mặc định này cho dữ liệu thật.

## 5. Cách 2 — Phát triển local (khuyến nghị)

Ba terminal riêng biệt.

Terminal 1 — chỉ MySQL bằng Docker:

```bash
cd /home/nvlan/projects/bluemoon-ktpm
docker-compose up -d mysql
docker-compose logs -f mysql   # chờ "ready for connections"
```

Terminal 2 — backend:

```bash
cd /home/nvlan/projects/bluemoon-ktpm/backend
export JWT_SECRET="$(openssl rand -hex 40)"
export DB_PASSWORD=root        # khớp MYSQL_ROOT_PASSWORD của compose
./gradlew bootRun
```

Terminal 3 — frontend:

```bash
cd /home/nvlan/projects/bluemoon-ktpm/frontend
npm ci
npm run dev
```

Ghi chú phát triển:

- Frontend tự tải lại khi sửa mã nguồn (Vite HMR).
- Backend không có hot reload: sửa mã nguồn phải dừng (`Ctrl+C`) và chạy lại `./gradlew bootRun`.
- Nếu backend ở máy khác, đặt `VITE_API_BASE_URL=http://<địa-chỉ>:8081/api/v1` trước khi chạy frontend.

## 6. Cách 3 — Không dùng Docker (H2 in-memory)

Dành cho chạy thử nhanh, không cần MySQL. Dữ liệu tạo lại mỗi lần khởi động (`create-drop`), mất toàn bộ khi tắt ứng dụng. Profile này dùng sẵn secret mẫu — không dùng cho môi trường thật.

```bash
cd /home/nvlan/projects/bluemoon-ktpm/backend
./gradlew bootRun --args='--spring.profiles.active=local'
```

Chạy thêm frontend như mục 5 để có giao diện. H2 Console tại `http://localhost:8081/h2-console` (JDBC URL: `jdbc:h2:mem:bluemoon`, user `sa`, mật khẩu để trống).

## 7. Build production

Backend:

```bash
cd /home/nvlan/projects/bluemoon-ktpm/backend
./gradlew clean bootJar
export JWT_SECRET="$(openssl rand -hex 40)"
export DB_PASSWORD='<mật khẩu MySQL>'
java -jar build/libs/apartment-manager-0.0.1-SNAPSHOT.jar
```

Lệnh `java -jar` yêu cầu **JDK 25** vì ứng dụng được biên dịch bằng Java 25. Nếu máy chỉ có JDK thấp hơn, dùng Docker (Cách 1) hoặc cài Temurin 25.

Frontend:

```bash
cd /home/nvlan/projects/bluemoon-ktpm/frontend
npm ci
npm run build        # sinh thư mục dist/, đi kèm type-check bằng tsc
npm run preview      # chạy thử bản build tại http://localhost:4173
```

Khi triển khai thật, phục vụ thư mục `dist/` bằng một web server tĩnh bất kỳ. Biến `VITE_API_BASE_URL` được đọc lúc build: đặt trước `npm run build` nếu backend không ở `localhost:8081`.

## 8. Kiểm thử

```bash
cd /home/nvlan/projects/bluemoon-ktpm/backend && ./gradlew test
cd /home/nvlan/projects/bluemoon-ktpm/frontend && npm run build && npm test
```

Kết quả hiện tại: backend 82 test, frontend 6 test, đều đạt. Mô tả phạm vi kiểm thử nằm trong `Testing.md`.

## 9. Xử lý lỗi thường gặp

| Triệu chứng | Nguyên nhân | Khắc phục |
|---|---|---|
| `failed to connect to the docker API at unix:///var/run/docker.sock` | Docker daemon chưa chạy | `sudo systemctl start docker` |
| `permission denied` khi gọi Docker | Tài khoản chưa thuộc group `docker` | `sudo usermod -aG docker $USER`, đăng xuất/đăng nhập lại |
| `JWT_SECRET must be set` hoặc lỗi khóa JWT quá ngắn | Thiếu `JWT_SECRET` hoặc dưới 64 ký tự (chạy với MySQL) | Đặt lại biến theo mục 3 |
| `EBADENGINE`, `Required: >=26` khi `npm install` | Node.js dưới 26 | Nâng Node.js lên 26 LTS |
| `Port 8081/3306/3000 already in use` | Cổng đã bị chiếm | `ss -ltnp \| grep :8081` để tìm tiến trình, hoặc dừng tiến trình đó |
| Backend lỗi kết nối MySQL (`Communications link failure`) | MySQL chưa sẵn sàng hoặc sai mật khẩu | Kiểm tra `docker-compose ps` (mysql phải `Healthy`); đặt `DB_PASSWORD` khớp `MYSQL_ROOT_PASSWORD` |
| Frontend gọi API không được khi đổi địa chỉ backend | Chưa đặt `VITE_API_BASE_URL`, hoặc đặt sau khi build | Đặt biến trước `npm run dev` / `npm run build` |
| Gradle tải JDK 25 rất lâu ở lần chạy đầu | Toolchain tự tải Temurin 25 qua foojay, lưu tại `~/.gradle/jdks/` | Bình thường; các lần sau dùng bản đã tải |

## 10. Dừng và dọn dẹp

| Trường hợp | Lệnh |
|---|---|
| Dừng backend/frontend chạy trong terminal | `Ctrl+C` |
| Dừng Docker Compose, giữ dữ liệu | `docker-compose stop` |
| Xóa container, mất dữ liệu MySQL trong compose | `docker-compose down -v` |
| Reset H2 (Cách 3) | Tắt và chạy lại backend |
| Xóa bản build frontend | `rm -rf frontend/dist` |
