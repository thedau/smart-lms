# Smart LMS

Ứng dụng quản lý học tập tiếng Việt: React + Vite, NestJS + TypeORM, PostgreSQL + pgvector. Mã nguồn được tạo theo `docs/original-spec.md`, các điểm bổ sung tại [bản rà soát](docs/spec-review.md).

Phương án hosting mới: [Cloudflare Pages + Render + Neon](docs/cloudflare-hosting.md), dùng [Supabase Storage cho tài liệu private](docs/supabase-storage.md) để tránh bước đăng ký thanh toán R2. Chỉ dùng Storage của Supabase; dữ liệu ứng dụng vẫn ở Neon, đăng nhập vẫn do NestJS quản lý. Cấu hình AWS và R2 vẫn có sẵn làm phương án tùy chọn.

Repository GitHub: `thedau/smart-lms`. Khi kết nối hosting: Cloudflare Pages dùng root `frontend`; Render dùng root `backend`, hoặc chọn Blueprint `render.yaml` ở root repo.

## Chạy ngay bằng Node.js

Cần Node.js 22 trở lên và npm. Từ thư mục `smart-lms`:

```powershell
npm install
npm run setup
npm run dev
```

Mở **http://127.0.0.1:5173**. Lần đầu script build backend, chạy migration và tạo dữ liệu mẫu. API chạy cổng 3000. PostgreSQL nhúng chạy riêng cổng 55432, có pgvector và lưu dữ liệu tại `.data/postgres`; secret và tài liệu local cũng nằm trong `.data`. Ctrl+C để dừng. Chỉ chạy một phiên `npm run dev` cùng lúc.

PostgreSQL nhúng (PGlite/WASM) dùng để thử và phát triển trên máy chưa có Docker; không đại diện cho kiểm thử tải hoặc vận hành nhiều kết nối trên RDS. Bản Docker/AWS dùng PostgreSQL đầy đủ.

| Vai trò | Email | Mật khẩu demo |
|---|---|---|
| Giảng viên | teacher@smartlms.local | Demo@12345 |
| Sinh viên | student@smartlms.local | Demo@12345 |
| Admin | admin@smartlms.local | Demo@12345 |

Chỉ seed tài khoản mẫu khi bật `SEED_DEMO=true`. Không sử dụng tài khoản mẫu trên môi trường công khai. Đăng ký mới mặc định là sinh viên; admin cấp vai trò giảng viên.

## Các luồng chính

- Giảng viên quản lý khóa học, bài giảng, tài liệu TXT/PDF/DOCX, câu hỏi, duyệt câu nháp và tạo bài kiểm tra.
- Sinh viên đăng ký khóa học, đọc tài liệu, làm bài có thời hạn, xem điểm và lộ trình theo chủ đề.
- Sinh câu hỏi theo tài liệu và chấm tự luận chạy dưới dạng job có trạng thái; chatbot trả nguồn truy xuất trong khóa học.
- Giảng viên xem bài nộp và sửa điểm tự luận. Admin quản lý người dùng/vai trò.

Chế độ local mặc định dùng **AI demo theo quy tắc**, không gọi LLM và không cần API key. Chế độ này phục vụ kiểm tra luồng. Để dùng AI thật, chạy backend với cấu hình provider `http` hoặc `bedrock` trong file env mẫu; thiết lập riêng embedding cùng số chiều vector. Runner `npm run dev` cố định demo để tránh phát sinh chi phí ngoài ý muốn; dùng quy trình Docker/backend riêng cho provider thật.

Tệp để thử upload: [docs/sample-lesson.txt](docs/sample-lesson.txt).

Kết nối mô hình thật bằng một Google AI Studio API key: [hướng dẫn Gemini trên Render](docs/gemini-ai.md). Đã hỗ trợ Gemini cho sinh nội dung và embedding; nhập key riêng vào backend để kích hoạt. Tài liệu có vector cũ cần tạo lại chỉ mục khi đổi model embedding.

## Kiểm tra

```powershell
npm run build
npm test
# Khi ứng dụng local đang chạy:
npm run test:integration
```

API dùng `/api/v1`; Swagger tại `http://localhost:3000/api/v1/docs` khi bật `ENABLE_SWAGGER=true`.

## Docker local

Cần Docker Desktop hoặc Docker Engine đang chạy.

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose exec -e SEED_DEMO=true backend npm run seed:prod
```

Mở http://localhost:8080. `docker compose down` dừng các service và giữ volume dữ liệu.

## Docker và AWS

Các file Docker Compose và hướng dẫn triển khai nằm trong `deploy/` và [docs/aws-deployment.md](docs/aws-deployment.md). CloudFormation mô tả hạ tầng; cài dự án không tự tạo tài nguyên AWS. AWS cần tài khoản, region, ngân sách, quyền IAM và cấu hình provider AI của chủ dự án.

Kiến trúc: CloudFront → S3 frontend; `/api/*` → EC2/nginx/NestJS; RDS private; S3 tài liệu private; IAM Role, CloudWatch và GitHub OIDC. Không cần NAT Gateway hoặc ALB cho bản demo nhỏ.

Không coi AWS Free Plan là máy chủ miễn phí vĩnh viễn. Hạn credit và dịch vụ được phép phụ thuộc tài khoản; kiểm tra trực tiếp [AWS FAQ](https://aws.amazon.com/free/free-tier-faqs/) và Billing trước khi tạo tài nguyên.

## Cấu trúc

```text
backend/       API, migration, seed, kiểm thử nghiệp vụ
frontend/      Giao diện React tiếng Việt
deploy/        Docker/nginx và hạ tầng AWS
scripts/       Runner local, integration, load test
docs/          Đặc tả gốc, bổ sung, use case, hướng dẫn
```

Xem [use case](docs/use-cases.md) và [kịch bản demo](docs/demo.md). Chỉ ghi nhận triển khai AWS, số liệu AI và tải sau khi chạy thật trên tài khoản đích.

Kết quả đã kiểm tra và những phần chưa xác nhận được ghi tại [verification.md](docs/verification.md).
