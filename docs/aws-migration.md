# Chuyển backend Smart LMS sang AWS

Profile production: `deploy/.env.aws.example`, có `DEPLOYMENT_TARGET=aws` để chặn cấu hình nhầm nhà cung cấp database/storage khác hoặc TLS không xác minh. Chạy local vẫn dùng PostgreSQL nhúng không cần dịch vụ AI.

| Thành phần hiện tại | AWS |
|---|---|
| Render / NestJS | EC2 + Node.js/systemd + nginx, API qua CloudFront |
| Neon PostgreSQL | RDS PostgreSQL private |
| Supabase Storage / R2 / uploads local | S3 private, giữ nguyên storage_key |
| Log trên host | systemd journal; cấu hình bộ thu CloudWatch trước vận hành |
| Đăng nhập NestJS/JWT và jobs PostgreSQL | Chạy cùng backend và RDS trên AWS |

Không cần đổi sang Cognito hoặc DynamoDB: database, tài khoản, phân quyền và job hiện tại tiếp tục hoạt động với cùng API. Frontend đang giữ URL Render hiện tại làm mặc định để push mã không chuyển traffic sớm. Workflow deploy AWS đặt rõ `VITE_API_BASE=/api/v1` để dùng API cùng origin CloudFront. Nếu tiếp tục ở Cloudflare Pages, đặt biến build `VITE_API_BASE=https://YOUR_DISTRIBUTION.cloudfront.net/api/v1` và `CORS_ORIGINS` backend thành origin Pages chính xác. Hoặc deploy frontend lên S3 bằng workflow AWS hiện có.

## 1. Chuẩn bị đích

Tạo stack theo [aws-deployment.md](aws-deployment.md), cấu hình RDS CA và `.env` ngoài release. Không tạo tài nguyên tự động khi chạy build, test hoặc `config:check`.

Trên EC2, từ thư mục `backend` của release đã tải lên, sau khi cài dependencies và build:

```bash
node --env-file=/opt/smart-lms/shared/.env dist/check-config.js
```

Lệnh này kiểm tra cấu hình offline; không chứng minh quyền IAM, kết nối RDS hay truy cập tài liệu. Kiểm tra thực tế ở bước 5.

## 2. Chuyển PostgreSQL

Sao lưu trước, chờ jobs pending/running xử lý xong rồi dừng ghi dữ liệu ở backend cũ. Dùng `pg_dump --format=custom --no-owner --no-acl` từ Neon/PostgreSQL nguồn, `pg_restore --no-owner --no-acl --exit-on-error` vào database RDS **trống** qua EC2/SSM. Giữ phiên bản pg_dump phù hợp PostgreSQL nguồn. Truyền credentials bằng biến môi trường/file `.pgpass` riêng, không đưa URL có mật khẩu vào lịch sử lệnh hoặc log. Database RDS private không mở cổng 5432 ra Internet.

Với bản sao từ phiên bản cũ còn cột vector, giữ extension tương ứng tại đích để restore trước, rồi chạy migration chuyển sang mảng số thông thường; bản mới không cần extension. Nên nâng cấp bản sao ở môi trường riêng trước khi chuyển. Không xóa extension bằng CASCADE. Giữ cả `app_settings`, `migrations`, tài khoản/password hash, courses, documents và jobs; không seed lại. Kiểm tra số lượng bản ghi, FK và tài khoản trên bản phục hồi trước khi đổi endpoint. Với dự án mới, bỏ restore và chạy migration trên RDS trống.

## 3. Sao chép tài liệu sang S3

Chạy từ `backend` trên máy/EC2 truy cập được PostgreSQL đích và cả hai storage. Nạp env AWS vào process, hoặc đặt `.env` backend trên máy vận hành, không commit. Cài dependencies và build trước. Với nguồn Supabase, thêm các biến **backend-only** sau vào env riêng của phiên chuyển dữ liệu:

```dotenv
SOURCE_STORAGE_PROVIDER=supabase
SOURCE_SUPABASE_S3_ENDPOINT=https://PROJECT_REF.storage.supabase.co/storage/v1/s3
SOURCE_SUPABASE_STORAGE_REGION=ap-southeast-1
SOURCE_SUPABASE_STORAGE_BUCKET=lms-documents
SOURCE_SUPABASE_S3_ACCESS_KEY_ID=SOURCE_KEY
SOURCE_SUPABASE_S3_SECRET_ACCESS_KEY=SOURCE_SECRET
```

Đọc nguồn R2: `SOURCE_STORAGE_PROVIDER=r2`, `SOURCE_R2_ACCOUNT_ID`, `SOURCE_R2_BUCKET`, `SOURCE_R2_ACCESS_KEY_ID`, `SOURCE_R2_SECRET_ACCESS_KEY`. Nguồn local: `SOURCE_STORAGE_PROVIDER=local`, `SOURCE_UPLOAD_DIR` trỏ đúng thư mục uploads gốc. Nguồn AWS S3 khác: `SOURCE_STORAGE_PROVIDER=s3`, `SOURCE_S3_DOCS_BUCKET`, `SOURCE_AWS_REGION`, dùng AWS credential chain hiện tại.

Đích lấy `S3_DOCS_BUCKET`, `AWS_REGION` từ profile AWS. IAM cần GetObject/PutObject dưới `courses/*` và ListBucket để phân biệt object thiếu (404) với không có quyền (403). Template cấp các quyền này cho EC2. Không dùng key Supabase làm AWS credentials.

```bash
npm run storage:migrate
npm run storage:migrate -- --apply
```

Lệnh đầu chỉ đọc danh sách document từ database và báo kế hoạch. `--apply` sao chép từng file, giữ key/tên/MIME, so SHA-256 sau khi đọc lại. File đích giống nguồn được bỏ qua; file khác nội dung làm lệnh dừng. Conditional PUT chống ghi đè nếu có tiến trình khác tạo object cùng lúc. Chạy lại sau lỗi để tiếp tục. Lệnh không sửa database hoặc xóa nguồn; chỉ chuyển file còn được bảng documents tham chiếu. Dừng ghi nguồn trong lần copy cuối, kiểm tra đủ file rồi mới chuyển traffic. Gỡ `SOURCE_*` khỏi runtime sau khi xong.

## 4. Kiểm tra và đổi traffic

Chạy migration và release theo hướng dẫn AWS. Không khởi động API mới trước khi copy tài liệu và migration hoàn tất. Từ thư mục deploy:

```bash
node --env-file=/opt/smart-lms/shared/.env dist/check-storage.js
```

`storage:check` upload/read/signed-download rồi xóa file riêng tại `courses/healthchecks/*`; lệnh dùng storage thật. Sau đó xác nhận health, đăng nhập tài khoản cũ, đọc/tải tài liệu, upload mới, soạn câu hỏi và hoàn tất bài thi/chấm điểm. Kiểm tra quyền giảng viên/sinh viên và log.

Chỉ đổi frontend sang API AWS sau khi kiểm tra đạt. Giữ backup và host cũ trong thời gian đối soát. Nếu rollback, dừng ghi host mới, đối soát dữ liệu mới rồi mới mở lại host cũ để tránh hai database phân kỳ. Không xóa nguồn trong đợt chuyển đầu.

Free Plan/credit có thời hạn và phụ thuộc dịch vụ; xem [AWS Free Tier](https://aws.amazon.com/free/) và Billing của tài khoản. Budget chỉ cảnh báo, không tự dừng mọi chi phí.
