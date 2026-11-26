# Tài liệu riêng tư trên Supabase Storage

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

Phương án mặc định từ 24/10/2026: Cloudflare Pages → Render → Neon; file PDF/DOCX/TXT nằm trong Supabase Storage. Thay R2 vì bước đăng ký R2 yêu cầu phương thức thanh toán. Supabase có gói Free dùng được không cần thẻ, gồm 1 GB file storage; project Free có thể pause sau một tuần không hoạt động. Nguồn: [pricing](https://supabase.com/pricing), [Free plan không cần thẻ](https://supabase.com/blog/observability-for-every-supabase-project-with-grafana-cloud).

Chỉ sử dụng Storage của Supabase. Database ứng dụng, pgvector và tài khoản LMS vẫn do Neon/NestJS quản lý; không cần chuyển sang Supabase Auth hoặc di chuyển database.

## 1. Tạo project và bucket

1. Mở [Supabase Dashboard](https://supabase.com/dashboard), tạo organization gói **Free** và project `smart-lms-files`. Chọn khu vực gần Singapore, chờ project sẵn sàng. Mật khẩu database Supabase không phải mật khẩu Neon và không được dùng làm S3 secret.
2. Vào **Storage**, tạo bucket **`lms-documents`**; giữ **Public bucket tắt**. Có thể đặt giới hạn file 10 MB khớp backend. Không tạo policy cho phép đọc/ghi công khai.
3. Trong cấu hình Storage/S3, bật S3 connection nếu chưa bật; tạo **S3 Access Key ID + Secret Access Key**. Sao chép **S3 endpoint** và **region** đúng như dashboard hiển thị. Nên dùng endpoint trực tiếp dạng `https://<project-ref>.storage.supabase.co/storage/v1/s3`.
4. Chỉ đặt cặp S3 key ở Environment của backend. Không dùng anon/publishable/service_role key thay cho S3 access key. S3 access key có quyền trên tất cả bucket trong project và bỏ qua RLS; nên dùng project riêng cho file LMS, không đặt vào frontend hoặc Git.

Tham khảo [S3 authentication](https://supabase.com/docs/guides/storage/s3/authentication) và [S3 compatibility](https://supabase.com/docs/guides/storage/s3/compatibility).

## 2. Cấu hình Render

Blueprint `render.yaml` đã mặc định dùng Supabase. Nhập các biến Storage sau cùng với `DATABASE_URL` của Neon và `CORS_ORIGINS` của frontend:

```dotenv
STORAGE_PROVIDER=supabase
SUPABASE_S3_ENDPOINT=https://YOUR_PROJECT_REF.storage.supabase.co/storage/v1/s3
SUPABASE_STORAGE_REGION=ap-southeast-1
SUPABASE_STORAGE_BUCKET=lms-documents
SUPABASE_S3_ACCESS_KEY_ID=YOUR_SUPABASE_S3_ACCESS_KEY_ID
SUPABASE_S3_SECRET_ACCESS_KEY=YOUR_SUPABASE_S3_SECRET_ACCESS_KEY
```

`ap-southeast-1` là ví dụ cho Singapore; sao chép region thực tế từ Supabase. Endpoint phải là HTTPS của Supabase, có đường dẫn `/storage/v1/s3`. Backend cũng chấp nhận hostname `<project-ref>.supabase.co`. Không đặt `AWS_REGION=auto`; AWS/Bedrock dùng cấu hình riêng.

Nếu Render đã được tạo với R2, đổi `STORAGE_PROVIDER` thành `supabase`, thêm đủ năm biến `SUPABASE_*`, xóa các biến `R2_*` không dùng rồi redeploy. Nếu đã có tài liệu ở R2/local/S3, thực hiện phần chuyển dữ liệu bên dưới trước khi đổi provider. Env đầy đủ: [deploy/.env.render.example](../deploy/.env.render.example).

## 3. Luồng upload và tải xuống

- Giảng viên upload qua NestJS; backend kiểm tra vai trò, chủ khóa học, loại file và giới hạn 10 MB, rồi ghi file vào bucket private qua S3 API.
- Neon chỉ lưu metadata, storage key và nội dung đã trích xuất. Key giữ nguyên dạng `courses/<course-id>/<uuid>.<extension>`.
- Backend đọc file qua S3 API để xử lý PDF/DOCX/TXT.
- Khi sinh viên tải, backend kiểm tra quyền/enrollment rồi cấp signed URL có hiệu lực 300 giây. Không cần bật bucket public; không chia sẻ link có chữ ký ra ngoài.
- Luồng hiện tại upload qua backend và tải bằng điều hướng trình duyệt nên không cần bucket CORS. NestJS vẫn cần `CORS_ORIGINS` cho domain Pages.

Adapter dùng region riêng của Supabase, path-style S3 và không gửi header mã hóa SSE-S3 dành riêng cho AWS. Không thêm SDK hoặc hệ thống đăng nhập mới.

## 4. Kiểm tra bucket thật

Trên máy cá nhân, nhập cấu hình vào `backend/.env` (file được Git bỏ qua). Từ thư mục `backend`:

```powershell
npm run build
npm run storage:check
```

Lệnh tạo một file thử với key ngẫu nhiên `healthchecks/<uuid>.txt`, upload, đọc lại, tải bằng signed URL rồi xóa file thử. Không in secret hoặc signed URL. Nếu xóa thất bại, thông báo chứa key file thử để xóa thủ công trong dashboard.

Sau deploy, kiểm tra thêm: đăng nhập giảng viên, upload `docs/sample-lesson.txt`, chờ tài liệu ready, sinh viên đã đăng ký tải được, người chưa đăng ký bị từ chối; restart backend và tải lại file. `npm run dev` ở root cố định local/demo nên không kiểm tra Supabase.

Chưa kiểm chứng tài khoản/bucket Supabase thật khi chưa có cấu hình của chủ dự án. Unit test dùng SDK thật với HTTP transport giả lập để kiểm tra chữ ký, endpoint, nội dung upload và URL có hạn.

## 5. Chuyển dữ liệu đã có

Với Neon database mới, không cần chuyển dữ liệu demo local. Nếu dùng lại database có tài liệu, sao chép mọi file gốc vào bucket Supabase **theo đúng storage_key hiện có**, kiểm tra đủ file và thử tải trước khi đổi provider. Đổi provider không tự chuyển file; không xóa bucket cũ trước khi đối chiếu xong.
