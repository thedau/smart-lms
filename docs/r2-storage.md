# Tài liệu private trên Cloudflare R2

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

Đây là phương án tùy chọn. Từ 24/10/2026, cấu hình deploy mặc định dùng [Supabase Storage](supabase-storage.md) để tránh bước đăng ký thanh toán R2.

Mã hỗ trợ `STORAGE_PROVIDER=local|s3|r2|supabase`. R2 dùng S3 API, endpoint riêng, region `auto` và credentials riêng, không dùng AWS IAM Role của phương án EC2. Cách cấu hình dựa trên [Cloudflare SDK example](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/) và [R2 authentication](https://developers.cloudflare.com/r2/api/tokens/).

## 1. Tạo bucket và quyền truy cập

1. Trong Cloudflare Dashboard, bật R2 nếu tài khoản chưa có. R2 cần subscription qua checkout; xem phần thanh toán trước khi xác nhận. Gói Standard có hạn mức miễn phí, sử dụng vượt hạn mức có thể tính phí. [Get started](https://developers.cloudflare.com/r2/get-started/), [Pricing](https://developers.cloudflare.com/r2/pricing/).
2. Tạo bucket Standard, ví dụ `lms-documents`. Giữ **Public Development URL/r2.dev và public custom domain tắt**. Không cần bật public để tải qua signed URL.
3. Tạo R2 S3 API credentials với quyền **Object Read & Write**, giới hạn vào bucket vừa tạo. Sao chép Account ID, Access Key ID và Secret Access Key vào Environment Variables của backend Render. Generic Cloudflare API token không thay thế được cặp S3 access/secret này.
4. Nếu bucket nằm trong jurisdiction riêng, sao chép đúng S3 API endpoint từ dashboard vào `R2_ENDPOINT`. Endpoint mặc định được suy ra từ Account ID; không dùng URL `r2.dev`.

## 2. Environment Variables của backend

```dotenv
STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=<Cloudflare Account ID 32 ký tự>
R2_BUCKET=lms-documents
R2_ACCESS_KEY_ID=<R2 S3 Access Key ID>
R2_SECRET_ACCESS_KEY=<R2 S3 Secret Access Key>
# Chỉ cần khi endpoint mặc định không phù hợp:
# R2_ENDPOINT=https://<account-id>.eu.r2.cloudflarestorage.com
```

Dùng [deploy/.env.render.example](../deploy/.env.render.example) cho cấu hình Render + Neon, thay phần `STORAGE_PROVIDER`/`SUPABASE_*` bằng cấu hình R2 ở trên nếu chủ động chọn R2. Blueprint cũng cần đổi tương tự. Không đặt credentials R2, database password hoặc JWT secret vào biến `VITE_*` hay repository. `AWS_REGION` vẫn dành cho AWS/Bedrock khi có dùng; không đổi thành `auto` chỉ vì dùng R2.

Backend fail ngay khi thiếu R2 credentials hoặc endpoint không thuộc account đã cấu hình. Mặc định local và cấu hình AWS S3 hiện có tiếp tục hoạt động. R2 không gửi header SSE-S3 của AWS; AWS vẫn dùng AES256 SSE-S3. Không có thay đổi định dạng key database: `courses/<course-id>/<uuid>.<extension>`.

## 3. Luồng dữ liệu

```mermaid
sequenceDiagram
    actor T as Giảng viên
    participant API as NestJS trên Render
    participant R2 as R2 private bucket
    participant DB as Neon PostgreSQL
    T->>API: Upload PDF/DOCX/TXT + JWT
    API->>API: Kiểm tra vai trò, chủ khóa học và file
    API->>R2: PutObject
    API->>DB: Lưu metadata và job xử lý
    API-->>T: 202, document_id và job_id
    API->>R2: GetObject để trích xuất nội dung
    API->>DB: Lưu chunks và embedding
    actor S as Sinh viên
    S->>API: Yêu cầu tải tài liệu + JWT
    API->>DB: Kiểm tra enrollment
    API-->>S: Signed GET URL, hết hạn sau 300 giây
    S->>R2: Tải file qua URL có thời hạn
```

File đi qua backend để kiểm tra giới hạn10MB và xử lý tài liệu. Vì không upload trực tiếp từ JavaScript trình duyệt lên R2, luồng này không cần bucket CORS. Link tải được mở như điều hướng trình duyệt; nếu sau này dùng `fetch()` trực tiếp vào R2 thì cấu hình CORS riêng.

Người giữ signed URL có thể tải file trong thời gian còn hiệu lực; không đăng link đó vào log hoặc chia sẻ công khai. Đây là link cấp quyền có thời hạn, không phải URL public cố định. [Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/).

## 4. Kiểm tra sau khi có credentials

Trên máy cá nhân, sao chép env mẫu vào `backend/.env`, nhập cấu hình riêng; không commit file này. Từ thư mục `backend`:

```powershell
npm run build
npm run storage:check
```

Lệnh tạo đúng **một object thử ngẫu nhiên** dưới `healthchecks/`, đọc lại bằng SDK, tải bằng signed URL rồi xóa object thử. Không in secret hoặc signed URL. Nếu cleanup thất bại, thông báo chứa key object thử để xóa thủ công. Lệnh này thực sự gọi dịch vụ ngoài, chỉ chạy sau khi đã cấu hình tài khoản/bucket của bạn.

Sau đó chạy backend và kiểm tra: upload TXT, chờ ready, sinh câu nháp, chatbot có nguồn, sinh viên đăng ký tải được tài liệu, tài khoản chưa đăng ký bị từ chối. Xác nhận tải lại được sau khi backend restart. Chưa có kết quả kiểm tra bucket thật trong source; unit test dùng SDK thật với HTTP transport giả lập.

## 5. Chuyển dữ liệu cũ

Nếu dùng Neon database mới thì không cần di chuyển metadata local demo. Nếu dùng lại database đang có tài liệu local/S3, cần sao chép **mọi file gốc theo đúng `storage_key` hiện có** sang bucket R2 trước khi đổi provider. Có thể dùng công cụ S3-compatible để copy; chỉ bật R2 sau khi đã đối chiếu số file và thử tải. Không tự chuyển provider trên cùng database rồi để các file cũ bị thiếu.

`npm run dev` ở root luôn cố định local + demo để thử offline; nó không kiểm tra bucket thật. Dùng env backend và quy trình Render riêng khi chạy R2.
