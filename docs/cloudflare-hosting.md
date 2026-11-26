# Cloudflare Pages + Render + Neon + Supabase Storage

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

Đối chiếu gói dịch vụ ngày 24/10/2026. Chưa tạo tài khoản, database hay deployment trên dịch vụ ngoài. Phương án mặc định đổi R2 thành Supabase Storage để tránh bước đăng ký thanh toán R2; database vẫn ở Neon và đăng nhập vẫn do NestJS quản lý.

## Phương án đề xuất

```text
Trình duyệt → Cloudflare Pages (React/Vite)
                         ↓ HTTPS
                Render Web Service (NestJS)
                         ↓ TLS
                   Neon PostgreSQL + pgvector
                NestJS → Supabase Storage (file private)
```

Cloudflare Pages host phần giao diện. Backend hiện là Node.js server có worker polling bằng interval, bcrypt và trích xuất PDF/DOCX; chọn môi trường Node.js thường để giữ luồng đang chạy. Cloudflare Workers có Node.js compatibility nhưng chuyển sang đó vẫn cần điều chỉnh bootstrap, tác vụ nền, lưu tệp và ngân sách CPU. Workers Free hiện có100.000 request/ngày và10ms CPU/request; không coi đây là cấu hình tương đương một máy chủ NestJS. [Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/), [Node HTTP API](https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/).

## Database miễn phí

| Dịch vụ | Free tại thời điểm kiểm tra | Đánh giá cho LMS |
|---|---|---|
| Neon |1GB Postgres/project,100 CU-hours/project/tháng; không cần thẻ; scale-to-zero khi không dùng |Ưu tiên khi giữ backend hiện tại và pgvector |
| Supabase |500MB database,1GB file storage, tối đa2 project active; pause sau1 tuần không hoạt động |Phù hợp nếu muốn thêm Auth, Storage, dashboard quản trị |

Nguồn: [Neon pricing](https://neon.com/pricing), [Neon pgvector](https://neon.com/docs/extensions/pgvector), [Supabase pricing](https://supabase.com/pricing), [Supabase pgvector](https://supabase.com/docs/guides/database/extensions/pgvector).

Không chọn Cloudflare D1 làm thay thế trực tiếp: D1 dùng SQLite semantics, trong khi schema hiện dùng PostgreSQL, JSONB, row lock và pgvector. Chuyển D1 sẽ phải đổi database layer và phần tìm kiếm vector. [D1 query documentation](https://developers.cloudflare.com/d1/best-practices/query-d1/).

## Cấu hình frontend trên Cloudflare Pages

Thứ tự thực hiện: tạo Neon → tạo Supabase Storage → deploy Render → deploy Pages → cập nhật CORS trên Render. Backend Render kết nối trực tiếp với Neon, không cần Hyperdrive.

1. Đưa repository lên GitHub/GitLab. Trong Cloudflare chọn Workers & Pages → Create → Pages → Import Git repository.
2. Với repo `thedau/smart-lms`, Root directory là `frontend`. Chỉ dùng `smart-lms/frontend` nếu bạn chủ động đặt dự án bên trong một monorepo khác.
3. Build command: `npm run build`; Build output directory: `dist`; Node version22 trở lên.
4. Thêm build variable `VITE_API_BASE=https://<backend-host>/api/v1`. Đây là địa chỉ công khai, không phải secret. Không đặt mật khẩu database, JWT secret hoặc LLM key vào biến `VITE_*`.
5. Đặt tên project khớp `name` trong `wrangler.jsonc` (hoặc sửa tên trong file), deploy và nhận URL `https://<project>.pages.dev`. Chưa có backend thì giao diện vẫn được phục vụ nhưng các chức năng API chưa hoạt động.

Đã có `frontend/wrangler.jsonc` và `_headers` để cấu hình output/cache. Giao diện đang dùng hash routing nên không cần rewrite route API về index.html. Vite dev proxy chỉ áp dụng local; không tự proxy sang backend khi deploy Pages. [Cloudflare React guide](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/).

Từ 25/10/2026, bản production có địa chỉ backend công khai mặc định trong `frontend/deployment.config.json`: `https://smart-lms-api-fz1l.onrender.com/api/v1`. Khi Cloudflare không truyền build variable vào Vite, giao diện vẫn gọi Render thay vì POST vào Pages và nhận HTTP 405. `VITE_API_BASE` có giá trị sẽ được ưu tiên; đổi biến này hoặc sửa file JSON nếu chuyển backend. File JSON chỉ chứa URL công khai, không chứa secrets. Chạy Vite ở chế độ dev vẫn dùng `/api/v1` qua proxy local. Sau khi thay biến build, cần build/deploy mới để bundle nhận giá trị; không dựa vào biến runtime của Pages Functions để cấu hình một bundle Vite đã build.

## Cấu hình Neon và backend

1. Tạo Neon project gần region backend; tạo database/role riêng cho LMS. Lấy connection string ở dashboard, không gửi mật khẩu qua chat hoặc commit Git.
2. Bật `CREATE EXTENSION IF NOT EXISTS vector;` trong SQL Editor. Migration của dự án cũng có lệnh này; dùng role migration đủ quyền.
3. Tạo Render Web Service từ source, chọn Node và Free; Root directory `backend`, Build `npm ci --include=dev && npm run build`, Start `npm run migration:run:prod && npm run start:prod`, Health Check Path `/api/v1/health`. Cần `--include=dev` để có TypeScript và type declarations khi `NODE_ENV=production`; script build gọi compiler được khóa phiên bản trong dự án, không dùng compiler toàn cục của host.
4. Điền env backend theo [deploy/.env.render.example](../deploy/.env.render.example), thay `DATABASE_URL` bằng Neon connection string dùng TLS xác minh chứng chỉ (`sslmode=verify-full`), `DB_SSL=true`, `DB_POOL_SIZE=3`, `NODE_ENV=production`, JWT secret ngẫu nhiên và `CORS_ORIGINS=https://<project>.pages.dev`. Nếu Pages chưa được tạo, tạm đặt `http://localhost:5173`, sau đó cập nhật đúng URL Pages (không dấu `/` cuối) rồi redeploy backend. Thêm origin tùy chỉnh/preview cụ thể khi cần, không dùng wildcard với dữ liệu cá nhân.
5. Chạy migration với connection string phù hợp cho DDL; runtime có thể dùng pooled URL do Neon cung cấp. Không tắt xác minh TLS để xử lý lỗi kết nối.
6. Kiểm tra đăng nhập, refresh, upload, quiz job, nộp bài và RAG trên hai domain HTTPS thật. Chưa có lần chạy kiểm chứng provider ngoài trong dự án này.

Render Free ngủ sau15 phút không có traffic; khởi động lại khoảng1 phút. File local mất khi restart/redeploy/sleep: không dùng `STORAGE_PROVIDER=local` để giữ tài liệu. Free Postgres trên Render hết hạn sau30 ngày, nên dùng Neon/Supabase cho database. [Render Free](https://render.com/docs/free).

Backend mặc định deploy dùng `STORAGE_PROVIDER=supabase`, credentials S3 riêng và URL tải có hạn 300 giây. Xem [hướng dẫn Supabase Storage](supabase-storage.md). Supabase Free có 1 GB file storage, 5 GB egress và có thể pause sau một tuần không hoạt động. Bucket giữ private; chỉ backend giữ S3 key. Worker polling vẫn dừng khi Render ngủ; đây là giới hạn của phương án backend free, chưa phải worker luôn chạy.

## Render Blueprint và tài khoản quản trị

Đã có `render.yaml` ở root repository `smart-lms`. Trong Render chọn New → Blueprint, kết nối GitHub và cấp quyền repo private `thedau/smart-lms`. Chọn Blueprint path `render.yaml`; `rootDir` là `backend`. Nếu đưa toàn bộ dự án vào một monorepo khác, cập nhật các đường dẫn theo vị trí mới. JWT secret được Render sinh tự động. Blueprint dùng Free và đợi CI pass trước auto-deploy, không tự tạo database hoặc Supabase bucket. Điền các biến được yêu cầu:

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | Neon connection string, giữ đúng database/role của bạn |
| `CORS_ORIGINS` | Origin Pages; tạm `http://localhost:5173` nếu chưa có |
| `SUPABASE_S3_ENDPOINT` | `https://<project-ref>.storage.supabase.co/storage/v1/s3` từ dashboard |
| `SUPABASE_STORAGE_REGION` | Region từ S3 configuration, ví dụ `ap-southeast-1` |
| `SUPABASE_S3_ACCESS_KEY_ID` | S3 Access Key ID của Supabase |
| `SUPABASE_S3_SECRET_ACCESS_KEY` | S3 Secret Access Key của Supabase |

Blueprint đặt `SUPABASE_STORAGE_BUCKET=lms-documents`; tạo bucket cùng tên hoặc sửa biến này. Không cần `R2_*`. Sau deploy mở `https://<backend>.onrender.com/api/v1/health` để kiểm tra API/database. Health không kiểm tra bucket; chạy `storage:check` theo hướng dẫn riêng. Khi Render đã chạy với R2, cập nhật Environment sang Supabase và redeploy (chuyển file cũ trước nếu có).

Production không seed tài khoản demo. Sau khi đăng ký tài khoản của chủ dự án qua giao diện, dùng Neon SQL Editor với role quản trị để cấp admin đúng tài khoản đã đăng ký, ví dụ `UPDATE users SET role='admin' WHERE email='<email-chu-du-an>';`. Sau đó đăng xuất/đăng nhập lại, dùng admin cấp teacher. Không cấp admin cho email mẫu hoặc mọi tài khoản.

## Phần còn cần trước khi deploy thật

- Tạo database Neon và cấu hình backend; Supabase trong phương án này chỉ lưu file.
- Tạo project Supabase Free và bucket private `lms-documents`, lấy S3 endpoint/region/access key/secret key; điền `SUPABASE_*` vào backend rồi chạy `npm run storage:check`. S3 keys có quyền mọi bucket trong project và bỏ qua RLS; dùng project riêng cho LMS và giữ key phía backend. [S3 authentication](https://supabase.com/docs/guides/storage/s3/authentication).
- Cấu hình LLM thật nếu cần; phí LLM tách khỏi miễn phí hosting/database.
- Chạy migration và kiểm thử trên deployment thật; chỉ seed demo trong môi trường trình bày có kiểm soát.
- Nếu yêu cầu môn học bắt buộc AWS, xác nhận việc đổi nền tảng có được chấp nhận trước khi thay nội dung báo cáo.

AWS S3 và [R2](r2-storage.md) vẫn là phương án tùy chọn. Chưa kiểm chứng bucket Supabase thật; test SDK dùng HTTP transport giả lập.
