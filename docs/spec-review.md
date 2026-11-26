# Rà soát và bổ sung đặc tả

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

Ngày rà soát: 23/10/2026. Bản gốc được lưu tại `original-spec.md`; các đoạn mã trong tài liệu là ví dụ cần hoàn thiện, không phải một ứng dụng đã triển khai.

Tài liệu đủ để bắt đầu xây dựng. Những bổ sung sau cần được áp dụng trong mã và khi triển khai:

| Nội dung | Quyết định |
|---|---|
| Đăng ký vai trò | Đăng ký công khai chỉ tạo sinh viên. Admin cấp quyền giảng viên. |
| Refresh token | Lưu bản băm, xoay vòng khi refresh, thu hồi khi đăng xuất. |
| Quyền truy cập | Kiểm tra sở hữu khóa học và enrollment ở service, không chỉ kiểm tra role. |
| Làm bài | Một lượt mỗi sinh viên/bài thi; thời hạn do server tính bằng thời điểm bắt đầu và thời điểm đóng. |
| Điểm và đáp án | Server tự tính điểm; không gửi đáp án đúng/rubric trước khi nộp. Chụp nội dung đề để sửa ngân hàng không làm thay đổi bài đang thi. |
| Nộp lặp | Transaction và ràng buộc duy nhất; request nộp lại không nhân đôi bài hoặc điểm. |
| AI | Có timeout, quota, validate JSON, giới hạn đầu vào. Tài liệu và bài làm là dữ liệu không đáng tin cậy trong prompt. |
| Chấm tự luận | Phân biệt điểm gợi ý và quyết định giảng viên; không ghi đè điểm giáo viên bằng job AI muộn. |
| Job nền | Có trạng thái lỗi và xử lý job dở dang khi khởi động; một worker cho bản nhỏ. Mở rộng nhiều instance cần hàng đợi/lease. |
| Embedding | Cấu hình số chiều nhất quán; đổi model cần tạo lại dữ liệu vector. |
| Demo | Chế độ demo dùng quy tắc và truy xuất nội dung để kiểm tra luồng, không dùng làm bằng chứng đánh giá chất lượng LLM. |
| Triển khai | Migration trước khi phục vụ traffic, health check sau deploy và hướng dẫn rollback. |

## Những chỗ cần sửa trong hướng dẫn kỹ thuật

- Không dùng `rejectUnauthorized: false` để kết nối RDS. Cài CA bundle và xác minh chứng chỉ/hostname. [AWS RDS TLS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html).
- Không chuyển mọi lỗi 403/404 của CloudFront thành HTTP 200/index.html: lỗi API cần giữ nguyên mã và JSON. Chỉ rewrite route frontend tại behavior S3. [CloudFront error responses](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesErrorPages.html).
- Chỉ giới hạn nguồn bằng prefix list CloudFront chưa xác thực distribution của chủ dự án. Cần header bí mật ở origin và kiểm tra tại nginx.
- Không bật `trust proxy: true` vô điều kiện; giới hạn proxy tin cậy theo kiến trúc thực tế.
- TypeORM hiện có hỗ trợ cột vector. Raw SQL vẫn hợp lệ nhưng phát biểu “TypeORM không hỗ trợ vector” trong bản gốc đã cũ. [TypeORM entities](https://typeorm.io/docs/entity/entities/).
- RDS tự khởi động lại sau tối đa bảy ngày dừng; storage/backup vẫn có thể tính phí. [AWS RDS stop](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html).
- AWS Free Tier thay đổi theo thời điểm đăng ký. FAQ hiện có điều khoản sáu tháng cho trải nghiệm đăng ký tháng 10/2026 và các đoạn về credit 12 tháng cho trường hợp khác. Cần lấy hạn thực tế từ Console/Settings của tài khoản, không khẳng định mọi credit đều 12 tháng. FAQ cũng nói đa số khách hàng mới không bắt buộc thêm phương thức thanh toán khi đăng ký. [AWS FAQ](https://aws.amazon.com/free/free-tier-faqs/).

## Nghiệm thu

1. Giảng viên tạo khóa học, tài liệu, câu hỏi nháp, duyệt và tạo đề.
2. Sinh viên đăng ký, xem bài học, làm bài và xem kết quả.
3. Chat chỉ truy xuất nguồn trong khóa học có quyền truy cập.
4. Giảng viên chấm/sửa điểm tự luận, sinh viên xem lộ trình theo chủ đề.
5. Admin quản lý vai trò; sinh viên không đọc được ngân hàng đáp án.
6. Build và kiểm thử local thành công; AWS có tài liệu triển khai riêng và chỉ được xác nhận hoạt động sau khi thực sự deploy bằng tài khoản của chủ dự án.

Các số liệu chất lượng AI, tải, chi phí thực tế và ảnh AWS Console phải được thu thập bằng lần chạy thật, không tạo số liệu thay thế.
