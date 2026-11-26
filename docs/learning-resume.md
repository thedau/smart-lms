# Học tiếp — đợt 2, ngày 02/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Hành vi mới

- Thẻ khóa học của sinh viên đã đăng ký mở lại bài giảng hoặc tài liệu vừa đọc trên trình duyệt này. Khi chưa có vị trí cũ, mở bài chưa hoàn thành đầu tiên; xem bài không tự đánh dấu hoàn thành.
- URL giữ tab và nội dung đang mở. Ví dụ `#/courses/COURSE_ID?tab=lessons&lesson=LESSON_ID` hoặc `#/courses/COURSE_ID?tab=documents&document=DOCUMENT_ID`. F5, Back và Forward tiếp tục đúng nội dung.
- Các bài giảng được gợi ý trong Lộ trình học dẫn thẳng đến bài tương ứng và mở rộng nội dung, kể cả khi trước đó đang đọc PDF khác.
- PDF nhớ số trang theo tài khoản và document ID, mở lại đúng trang sau khi đóng, đổi sang nội dung chữ, tải lại trang hoặc đăng nhập lại trên cùng trình duyệt. Khi số trang tài liệu giảm, vị trí cũ được giới hạn về trang còn tồn tại.
- Với liên kết đến bài/tài liệu không còn trong khóa học: hiển thị thông báo và danh sách hiện có; bài giảng có phương án chọn bài thay thế. Không truy xuất một document ID tùy ý bên ngoài danh sách khóa học.
- Tab chỉ được chọn trong các tab người dùng có quyền thấy. Bài giảng/tài liệu/điểm hoàn thành vẫn được đọc và kiểm tra quyền ở API như trước.

## Lưu trữ và giới hạn

Vị trí đọc dùng **localStorage**, riêng theo tài khoản và khóa học/tài liệu. Chỉ lưu ID và số trang, không lưu nội dung tài liệu, đáp án hoặc token. Vị trí đọc được giữ qua đăng xuất để cùng tài khoản có thể học tiếp lần sau. Tài khoản khác không dùng cùng vị trí này.

Đây là ghi nhớ trên một trình duyệt, chưa đồng bộ thiết bị. Xóa dữ liệu trình duyệt sẽ xóa vị trí đọc. Nếu storage bị chặn/hết quota, việc đọc tiếp tục và giao diện thông báo không lưu được; đường dẫn vẫn giữ bài/tài liệu, còn số trang PDF có thể phải chọn lại.

Bản nháp form ở đợt 1 vẫn dùng sessionStorage và xóa khi đăng xuất/hết phiên, độc lập với vị trí đọc.

## Kiểm tra

- 7 kiểm tra mới cho đường dẫn, query không hợp lệ, cách ly tài khoản/khóa học/tài liệu, ưu tiên bài được chỉ định, vị trí đã xóa, số trang vượt giới hạn và storage hỏng/bị chặn.
- Tổng `npm test`: 28 backend + 26 frontend tests đạt; build TypeScript/Vite đạt.
- Browser QA dùng database PGlite/pgvector tạm trong bộ nhớ, tài khoản demo và PDF 14 trang từ bộ fixture của dependency `pdf-parse`; không dùng database hoặc tài liệu production.
- Đã xác nhận bài thứ hai còn mở sau F5, link Tiếp tục học chứa đúng lesson/document, PDF khôi phục trang 7/14 sau F5, Back/Forward đóng/mở tài liệu, và lộ trình mở thẳng bài thứ ba.
- Ảnh kiểm tra local: `.data/ux-pdf-resume.png`, không commit.

## Trạng thái phát hành

Đợt 1 và phần chuẩn bị migration đã push ở commit `213ba76`. Trước push đã giữ API Render hiện tại làm fallback production; riêng job deploy AWS đặt `VITE_API_BASE=/api/v1`. Đã kiểm tra hai cấu hình build chọn đúng endpoint. Không tự thực thi change set AWS hoặc chuyển dữ liệu thật.
