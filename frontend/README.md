# Blue Moon — frontend

React + TypeScript + Vite client của backend apartment-manager.

## Chạy thử (local)

```bash
npm ci
npm run dev        # http://localhost:3000, API mặc định http://localhost:8081/api/v1
```

Đặt `VITE_API_BASE_URL` trước khi chạy nếu backend ở địa chỉ khác.

## Deploy

Frontend được build thành bản tĩnh và phục vụ bởi nginx (kèm proxy `/api/v1` sang backend)
bên trong Docker Compose ở thư mục gốc của repo — xem mục "Deploy trực tiếp" trong
[../docs/HUONG-DAN-CHAY.md](../docs/HUONG-DAN-CHAY.md). Không tự phục vụ thư mục `dist/` bằng
các cách khác để tránh lệch cấu hình proxy.
