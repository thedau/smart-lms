# Cloudflare Pages + PostgreSQL miễn phí

Đối chiếu gói dịch vụ ngày 24/10/2026. Chưa tạo tài khoản, database hay deployment trên dịch vụ ngoài.

## Phương án đề xuất

```text
Trình duyệt → Cloudflare Pages (React/Vite)
                         ↓ HTTPS
                Render Web Service (NestJS)
                         ↓ TLS
                   Neon PostgreSQL + pgvector
                NestJS → Cloudflare R2 (file private)
```

Cloudflare Pages host phần giao diện. Backend hiện là Node.js server có worker polling bằng interval, bcrypt và trích xuất PDF/DOCX; chọn môi trường Node.js thường để giữ luồng đang chạy. Cloudflare Workers có Node.js compatibility nhưng chuyển sang đó vẫn cần điều chỉnh bootstrap, tác vụ nền, lưu tệp và ngân sách CPU. Workers Free hiện có100.000 request/ngày và10ms CPU/request; không coi đây là cấu hình tương đương một container NestJS. [Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/), [Node HTTP API](https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/).

## Database miễn phí

| Dịch vụ | Free tại thời điểm kiểm tra | Đánh giá cho LMS |
|---|---|---|
| Neon |1GB Postgres/project,100 CU-hours/project/tháng; không cần thẻ; scale-to-zero khi không dùng |Ưu tiên khi giữ backend hiện tại và pgvector |
| Supabase |500MB database,1GB file storage, tối đa2 project active; pause sau1 tuần không hoạt động |Phù hợp nếu muốn thêm Auth, Storage, dashboard quản trị |

Nguồn: [Neon pricing](https://neon.com/pricing), [Neon pgvector](https://neon.com/docs/extensions/pgvector), [Supabase pricing](https://supabase.com/pricing), [Supabase pgvector](https://supabase.com/docs/guides/database/extensions/pgvector).

Không chọn Cloudflare D1 làm thay thế trực tiếp: D1 dùng SQLite semantics, trong khi schema hiện dùng PostgreSQL, JSONB, row lock và pgvector. Chuyển D1 sẽ phải đổi database layer và phần tìm kiếm vector. [D1 query documentation](https://developers.cloudflare.com/d1/best-practices/query-d1/).

## Cấu hình frontend trên Cloudflare Pages

1. Đưa repository lên GitHub/GitLab. Trong Cloudflare chọn Workers & Pages → Create → Pages → Import Git repository.
2. Nếu repository chứa thư mục cha như hiện tại, Root directory là `smart-lms/frontend`. Nếu repository bắt đầu ngay tại `smart-lms`, dùng `frontend`.
3. Build command: `npm run build`; Build output directory: `dist`; Node version22 trở lên.
4. Thêm build variable `VITE_API_BASE=https://<backend-host>/api/v1`. Đây là địa chỉ công khai, không phải secret. Không đặt mật khẩu database, JWT secret hoặc LLM key vào biến `VITE_*`.
5. Đặt tên project khớp `name` trong `wrangler.jsonc` (hoặc sửa tên trong file), deploy và nhận URL `https://<project>.pages.dev`. Chưa có backend thì giao diện vẫn được phục vụ nhưng các chức năng API chưa hoạt động.

Đã có `frontend/wrangler.jsonc` và `_headers` để cấu hình output/cache. Giao diện đang dùng hash routing nên không cần rewrite route API về index.html. Vite dev proxy chỉ áp dụng local; không tự proxy sang backend khi deploy Pages. [Cloudflare React guide](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/).

## Cấu hình Neon và backend

1. Tạo Neon project gần region backend; tạo database/role riêng cho LMS. Lấy connection string ở dashboard, không gửi mật khẩu qua chat hoặc commit Git.
2. Bật `CREATE EXTENSION IF NOT EXISTS vector;` trong SQL Editor. Migration của dự án cũng có lệnh này; dùng role migration đủ quyền.
3. Tạo Render Web Service từ source, chọn Node và Free; Root directory `smart-lms/backend`, Build `npm ci && npm run build`, Start `npm run migration:run:prod && npm run start:prod`, Health Check Path `/api/v1/health`.
4. Điền env backend theo `backend/.env.example`, thay `DATABASE_URL` bằng Neon connection string dùng TLS xác minh chứng chỉ (`sslmode=verify-full`), `DB_SSL=true`, `DB_POOL_SIZE=3`, `NODE_ENV=production`, JWT secret ngẫu nhiên và `CORS_ORIGINS=https://<project>.pages.dev`. Thêm origin tùy chỉnh/preview cụ thể khi cần, không dùng wildcard với dữ liệu cá nhân.
5. Chạy migration với connection string phù hợp cho DDL; runtime có thể dùng pooled URL do Neon cung cấp. Không tắt xác minh TLS để xử lý lỗi kết nối.
6. Kiểm tra đăng nhập, refresh, upload, quiz job, nộp bài và RAG trên hai domain HTTPS thật. Chưa có lần chạy kiểm chứng provider ngoài trong dự án này.

Render Free ngủ sau15 phút không có traffic; khởi động lại khoảng1 phút. File local mất khi restart/redeploy/sleep: không dùng `STORAGE_PROVIDER=local` để giữ tài liệu. Free Postgres trên Render hết hạn sau30 ngày, nên dùng Neon/Supabase cho database. [Render Free](https://render.com/docs/free).

Backend đã hỗ trợ `STORAGE_PROVIDER=r2`, credentials riêng và URL tải có hạn. Xem [hướng dẫn R2](r2-storage.md). Worker polling vẫn dừng khi service ngủ; đây là giới hạn của phương án backend free, chưa phải worker luôn chạy.

## Render Blueprint và tài khoản quản trị

Đã có `render.yaml` ở root repository `smart-lms`. Chọn Blueprint path `render.yaml` trong Render; `rootDir` là `backend`. Nếu đưa toàn bộ dự án vào một monorepo khác, cập nhật các đường dẫn theo vị trí mới. Điền các biến `sync: false` khi setup; JWT secret được Render sinh tự động. Blueprint dùng Free và đợi CI pass trước auto-deploy, không tự tạo database hoặc R2.

Production không seed tài khoản demo. Sau khi đăng ký tài khoản của chủ dự án qua giao diện, dùng Neon SQL Editor với role quản trị để cấp admin đúng tài khoản đã đăng ký, ví dụ `UPDATE users SET role='admin' WHERE email='<email-chu-du-an>';`. Sau đó đăng xuất/đăng nhập lại, dùng admin cấp teacher. Không cấp admin cho email mẫu hoặc mọi tài khoản.

## Phần còn cần trước khi deploy thật

- Chọn/tạo tài khoản Neon hoặc Supabase và cấu hình backend.
- Tạo R2 bucket private và token có quyền giới hạn bucket; điền `R2_*` vào backend rồi chạy `npm run storage:check`.
- Cấu hình LLM thật nếu cần; phí LLM tách khỏi miễn phí hosting/database.
- Chạy migration và kiểm thử trên deployment thật; chỉ seed demo trong môi trường trình bày có kiểm soát.
- Nếu yêu cầu môn học bắt buộc AWS, xác nhận việc đổi nền tảng có được chấp nhận trước khi thay nội dung báo cáo.
