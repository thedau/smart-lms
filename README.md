# Smart LMS

Ứng dụng quản lý học tập tiếng Việt: React + Vite, NestJS + TypeORM, PostgreSQL + pgvector. Mã nguồn được tạo theo `docs/original-spec.md`, các điểm bổ sung tại [bản rà soát](docs/spec-review.md).

Phương án production đang chuẩn bị: **Amazon Web Services (AWS)** — NestJS trên EC2, PostgreSQL + pgvector trên RDS, tài liệu private trên S3, AI và embedding qua Amazon Bedrock, logs trên CloudWatch. Đăng nhập và phân quyền tiếp tục do NestJS quản lý. Xem [triển khai AWS](docs/aws-deployment.md) và [chuyển backend hiện tại sang AWS](docs/aws-migration.md).

Website hiện tại tiếp tục dùng Cloudflare Pages + API Render cho đến khi chuyển traffic được xác nhận. Khi chuyển sang AWS, frontend có thể dùng S3 + CloudFront trong stack hoặc tiếp tục dùng Cloudflare Pages và gọi API AWS qua CloudFront. [Cloudflare Pages + Render + Neon](docs/cloudflare-hosting.md), [Supabase Storage](docs/supabase-storage.md) và Gemini được giữ làm tài liệu cho hệ thống cũ; profile AWS không phụ thuộc các dịch vụ này.

Repository GitHub: `thedau/smart-lms`. Khi kết nối hosting: Cloudflare Pages dùng root `frontend`; Render dùng root `backend`, hoặc chọn Blueprint `render.yaml` ở root repo.

## Chạy ngay bằng Node.js

Cần Node.js 22.16 trở lên và npm. Từ thư mục `smart-lms`:

```powershell
npm install
npm run setup
npm run dev
```

Mở **http://127.0.0.1:5173**. Lần đầu script build backend, chạy migration và tạo dữ liệu mẫu. API chạy cổng 3000. PostgreSQL nhúng chạy riêng cổng 55432, có pgvector và lưu dữ liệu tại `.data/postgres`; secret và tài liệu local cũng nằm trong `.data`. Ctrl+C để dừng. Chỉ chạy một phiên `npm run dev` cùng lúc.

PostgreSQL nhúng (PGlite/WASM) dùng để thử và phát triển trên máy cá nhân; không đại diện cho kiểm thử tải hoặc vận hành nhiều kết nối trên RDS. Môi trường vận hành dùng PostgreSQL đầy đủ.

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

Form bài giảng/câu hỏi tự giữ bản nháp trong sessionStorage của tab hiện tại, riêng theo tài khoản và form, tối đa 24 giờ. Nháp được xóa khi lưu thành công, bỏ thay đổi, đăng xuất hoặc hết phiên. Nếu trình duyệt chặn lưu trữ, form thông báo để người dùng giữ trang mở. Đăng nhập có thời hạn chờ/thử lại; lỗi mạng tạm thời không tự xóa phiên. Xem [cải thiện trải nghiệm](docs/ux-improvements.md).

Sinh viên có thể học tiếp đúng bài hoặc tài liệu đã mở; PDF nhớ số trang trên cùng trình duyệt, theo tài khoản. URL giữ tab/bài/tài liệu để F5 và Back/Forward hoạt động; lộ trình dẫn thẳng tới bài được gợi ý. Vị trí đọc dùng localStorage, chưa đồng bộ thiết bị. Xem [học tiếp](docs/learning-resume.md).

Trợ lý có lịch sử riêng theo tài khoản và khóa học, lưu trên máy chủ. Có thể mở lại hội thoại, hỏi tiếp theo ngữ cảnh và mở tài liệu từ trích dẫn để đối chiếu. Gửi lại cùng lần gửi không tạo câu trả lời trùng; đổi khóa học khi đang chờ không đưa câu trả lời sang hội thoại khác. Xem [lịch sử chat](docs/chat-history.md).

Bài thi hiển thị trạng thái lưu đã được máy chủ xác nhận, giữ bản chưa lưu trong tab và kiểm tra phiên bản để ngăn hai tab ghi đè đáp án. Đồng hồ đồng bộ máy chủ; khi hết hạn, máy chủ chỉ chấm bản đã lưu trước hạn. Xem [lưu bài thi và phục hồi](docs/exam-recovery.md).

Giảng viên có bảng điểm theo từng bài kiểm tra, lọc sinh viên/trạng thái, xem người chưa làm và xuất CSV đầy đủ kết quả lọc. Thông báo lớp có nháp, sửa/lưu trữ/khôi phục và trạng thái đã đọc theo tài khoản; sinh viên thấy số chưa đọc trên thẻ khóa học. Xem [công cụ quản lý lớp](docs/classroom-tools.md).

Lớp riêng chỉ hiện với thành viên và người quản lý; sinh viên tham gia bằng mã mời do giảng viên tạo. Có thể đóng đăng ký, đổi/tắt mã và gỡ thành viên. Sinh viên có ghi chú riêng theo bài/tài liệu, lưu trữ/khôi phục và sổ câu trắc nghiệm sai để thử lại mà không đổi điểm gốc. Xem [lớp riêng và ôn tập cá nhân](docs/personal-study.md).

Trang “Lịch bài kiểm tra” tổng hợp lịch trong các lớp có quyền truy cập, lọc theo ngày/lớp/trạng thái, hiển thị hạn cá nhân của bài đang làm và mở nhanh bài hoặc kết quả. Có thể xuất toàn bộ kết quả lọc thành tệp `.ics` để nhập vào lịch cá nhân. Xem [lịch bài kiểm tra](docs/exam-schedule.md).

Giảng viên/admin có thể nhập nhiều câu hỏi từ tệp JSON: tải mẫu, xem lỗi theo câu, xem trước rồi xác nhận tạo bản nháp. Có xuất theo trạng thái/loại/chủ đề để tái sử dụng giữa các lớp; gửi lại cùng lần nhập không tạo trùng. Xem [nhập/xuất câu hỏi](docs/question-transfer.md) và [tệp mẫu](docs/sample-questions.json).

Tab “Tiến độ học tập” cho chủ lớp/admin tổng hợp bài giảng đã hoàn thành của thành viên hiện tại, bài kiểm tra đã nộp/chờ chấm và điểm trung bình bài đã chấm. Có tìm kiếm, lọc/sắp xếp, xem từng bài giảng của sinh viên và xuất CSV đủ kết quả lọc. Xem [theo dõi tiến độ lớp](docs/course-progress.md).

Trình soạn bài kiểm tra giữ nháp theo tài khoản/tab, tìm câu đã duyệt, đổi thứ tự/điểm và xem trước đề. Chủ lớp/admin sửa cấu hình đề khi chưa có lượt làm; đề đã có lượt làm có thể tạo bản sao với lịch mới. Gửi lại cùng lần tạo không nhân đôi đề; hai tab sửa được đối chiếu phiên bản. Xem [soạn và tái sử dụng bài kiểm tra](docs/exam-authoring.md).

Chế độ local mặc định dùng **AI demo theo quy tắc**, không gọi LLM và không cần API key. Chế độ này phục vụ kiểm tra luồng. Để dùng AI thật, chạy backend với cấu hình provider `http` hoặc `bedrock` trong file env mẫu; thiết lập riêng embedding cùng số chiều vector. Runner `npm run dev` cố định demo để tránh phát sinh chi phí ngoài ý muốn; dùng quy trình backend riêng cho provider thật.

Tệp để thử upload: [docs/sample-lesson.txt](docs/sample-lesson.txt).

Kết nối mô hình thật bằng một Google AI Studio API key: [hướng dẫn Gemini trên Render](docs/gemini-ai.md). Đã hỗ trợ Gemini cho sinh nội dung và embedding; nhập key riêng vào backend để kích hoạt. Tài liệu có vector cũ cần tạo lại chỉ mục khi đổi model embedding.

Xem [hướng dẫn theo vai trò](docs/user-guide.md) và [sao lưu/khôi phục](docs/backup.md) cho các luồng vận hành.

## Kiểm tra

```powershell
npm run build
npm test
# Khi ứng dụng local đang chạy:
npm run test:integration
```

API dùng `/api/v1`; Swagger tại `http://localhost:3000/api/v1/docs` khi bật `ENABLE_SWAGGER=true`.

## Chạy trực tiếp và vận hành

Xem [hướng dẫn Node.js/PostgreSQL](docs/running.md) để chạy local, kết nối PostgreSQL đầy đủ, chạy dịch vụ nền và kiểm tra giao diện. `npm run dev` vẫn là lệnh bắt đầu nhanh; không thay đổi dữ liệu cục bộ đã có.

Mẫu triển khai trong `deploy/` dùng Node.js 22, systemd và nginx. Hạ tầng tại [docs/aws-deployment.md](docs/aws-deployment.md) chỉ là mã nguồn chuẩn bị; build/test không cấp phát tài nguyên hay chuyển traffic.

Kiến trúc: CloudFront → S3 frontend; `/api/*` → EC2/nginx/NestJS; RDS private; S3 tài liệu private; IAM Role, CloudWatch và GitHub OIDC. Không cần NAT Gateway hoặc ALB cho bản demo nhỏ.

Không coi AWS Free Plan là máy chủ miễn phí vĩnh viễn. Hạn credit và dịch vụ được phép phụ thuộc tài khoản; kiểm tra trực tiếp [AWS FAQ](https://aws.amazon.com/free/free-tier-faqs/) và Billing trước khi tạo tài nguyên.

## Cấu trúc

```text
backend/       API, migration, seed, kiểm thử nghiệp vụ
frontend/      Giao diện React tiếng Việt
deploy/        Dịch vụ Node.js, nginx và hạ tầng AWS
scripts/       Runner local, integration, load test
docs/          Đặc tả gốc, bổ sung, use case, hướng dẫn
```

Xem [use case](docs/use-cases.md) và [kịch bản demo](docs/demo.md). Chỉ ghi nhận triển khai AWS, số liệu AI và tải sau khi chạy thật trên tài khoản đích.

Kết quả đã kiểm tra và những phần chưa xác nhận được ghi tại [verification.md](docs/verification.md).

### Luồng giảng dạy bổ sung

Công bố đáp án theo lịch/thủ công; bài tập PDF/DOCX/TXT có lịch sử nộp và chấm; thông báo tập trung; điểm tổng kết theo trọng số; hỏi đáp gắn bài giảng; yêu cầu xem lại điểm. Xem [hướng dẫn sử dụng](docs/teaching-workflows.md). Các kiểm tra tích hợp mới chạy bằng `npm run test:teaching` sau khi build.

### Công việc và công cụ lớp học

Việc cần làm theo vai trò; lịch chung bài thi/bài tập; chấm bài tập theo tiêu chí; gia hạn riêng; lọc/tải nhiều bài nộp và nhận xét mẫu; sao chép nội dung sang lớp mới. Xem [hướng dẫn](docs/course-workflows.md).
