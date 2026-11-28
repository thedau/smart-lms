# Chạy ứng dụng trực tiếp

## Phát triển và demo trên Windows, macOS hoặc Linux

Cài Node.js 22 trở lên, npm và Git. Từ thư mục gốc dự án:

```sh
npm install
npm run setup
npm run dev
```

Mở `http://127.0.0.1:5173`. Runner tự tạo cơ sở dữ liệu PGlite, migration, tài khoản mẫu và thư mục tài liệu. Dữ liệu nằm trong `.data/`; đóng cửa sổ hoặc Ctrl+C dừng ứng dụng. Chỉ chạy một runner cùng lúc. Không xóa `.data/` nếu cần giữ dữ liệu học tập.

Nếu cổng mặc định đang được ứng dụng khác dùng, đặt `LOCAL_API_PORT` và `LOCAL_WEB_PORT` trước khi chạy; proxy giao diện tự đi theo cổng API. `LOCAL_DB_PORT` đổi cổng PGlite. Ví dụ PowerShell: `$env:LOCAL_API_PORT='3001'; $env:LOCAL_WEB_PORT='5174'; npm run dev`. Không cần thay mã nguồn.

PGlite dùng cho phát triển và demo một máy. Nó không thay thế kiểm thử nhiều kết nối hoặc PostgreSQL vận hành thật. AI ở runner này là chế độ demo, không cần khóa API. Các tài khoản demo nằm trong README.

## Dùng PostgreSQL đầy đủ

Chuẩn bị PostgreSQL có extension `vector`, tạo database và người dùng riêng. Sao chép `backend/.env.example` thành `backend/.env`; điền `DATABASE_URL`, `JWT_SECRET` riêng, `STORAGE_PROVIDER=local`, đường dẫn `UPLOAD_DIR` và cấu hình TLS tương ứng. Không commit tệp cấu hình thật. Không đặt khóa backend trong biến `VITE_*`.

```sh
npm run setup
npm run build
cd backend
npm run config:check
npm run migration:run:prod
# Chỉ bật SEED_DEMO=true khi cần dữ liệu mẫu trong database thử nghiệm.
npm run start:prod
```

Chạy giao diện ở cửa sổ khác bằng `npm run dev --prefix frontend`, hoặc phục vụ `frontend/dist` bằng dịch vụ hosting tĩnh. Khi build bản phát hành, đặt `VITE_API_BASE` đúng địa chỉ API; `/api/v1` chỉ phù hợp khi có proxy cùng tên miền. Frontend mặc định production vẫn dùng địa chỉ hosting cũ cho đến khi chuyển traffic được xác nhận.

## Chạy liên tục trên Linux

`deploy/smart-lms.service` chạy Node.js bằng người dùng hệ thống riêng, tự khởi động lại khi lỗi; stdout/stderr ghi vào `/var/log/smart-lms/backend.log`, journal giữ vòng đời dịch vụ. `deploy/release.sh` cài dependencies, build, kiểm tra cấu hình, chạy migration, cập nhật bản phát hành, khởi động dịch vụ và kiểm tra API/proxy. Script dành cho máy chủ riêng đã được chuẩn bị; không chạy trên máy cá nhân hoặc tự động trong build/test.

Với Amazon Linux 2023, mẫu hạ tầng chuẩn bị Node.js 22, npm, nginx và CA cho database. Tài liệu chính thức: [Node.js trên Amazon Linux](https://docs.aws.amazon.com/linux/al2023/ug/nodejs.html). Chưa thực hiện triển khai AWS trong đợt này.

```sh
sudo systemctl status smart-lms
sudo journalctl -u smart-lms -n 100 --no-pager
sudo systemctl restart smart-lms
```

Các lệnh trên chỉ dùng trên máy chủ đã cài dịch vụ. Release AWS cài CloudWatch Agent và timer logrotate, đọc BACKEND_LOG_GROUP từ cấu hình riêng; cần xác nhận log/metrics tới AWS thật sau triển khai. Dữ liệu và cấu hình nằm ngoài thư mục release; phục hồi database phải làm theo quy trình sao lưu.

## Kiểm tra

```sh
npm run build
npm test
npm run test:readiness
npx playwright install chromium
npm run test:ui
```

Bộ giao diện tự tạo database và tài khoản tạm, chạy trên cổng 3011/5175, không ghi vào dữ liệu `.data/postgres` đang học. Windows có thể dùng Edge sẵn có bằng biến `UI_TEST_BROWSER_CHANNEL=msedge`.

Khi API thử nghiệm đang chạy, đặt `TEST_API_URL` tới đúng API rồi chạy `npm run test:integration`. Bộ này có ghi dữ liệu kiểm thử; không chạy vào hệ thống thật. CI dùng PostgreSQL 17 cài trực tiếp trên máy Linux tạm; thư viện và tiến trình được dọn khi runner kết thúc.
