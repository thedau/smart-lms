# Bảng điểm và thông báo lớp — đợt 5, ngày 03/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Bảng điểm

Tab “Bảng điểm & chấm bài” của giảng viên/admin thay danh sách bài nộp cũ. Chọn bài kiểm tra, tìm tên/email và lọc trạng thái; mỗi trang 25 sinh viên. Danh sách gồm người đang đăng ký và người có bài làm của bài kiểm tra đó, kể cả đã rời lớp. Không coi chưa làm bài là điểm 0.

Trạng thái: chưa làm; chưa làm và bài đã đóng; đang làm; hết giờ chờ xác nhận; chờ chấm; đã chấm xong. Bài đang làm/hết giờ chưa xác nhận không hiển thị điểm. Điểm chờ chấm là điểm tạm; trung bình chỉ tính phần trăm của bài đã chấm xong. Tổng quan tính toàn bộ danh sách bài kiểm tra, độc lập bộ lọc tên/trạng thái. Giữ độ chính xác hai chữ số thập phân khi hiển thị.

Bảng điểm không tự hoàn tất mọi bài quá hạn trong lúc đọc. “Xác nhận & xem” mở luồng kết quả hiện có để máy chủ hoàn tất bản nháp đã lưu. “Xem & chấm” mở bài nộp cho giảng viên chấm tự luận.

CSV xuất **toàn bộ kết quả đang lọc**, không chỉ trang hiện tại, có UTF-8 BOM và tên cột tiếng Việt. Trường văn bản được quote/escape và vô hiệu hóa đầu ô có thể bị ứng dụng bảng tính thực thi như công thức. Điểm chưa có để trống; phần trăm chính thức chỉ có khi chấm xong. Nếu kết quả vượt 5.000 dòng, yêu cầu lọc hẹp hơn, không xuất thiếu dòng một cách im lặng. Phản hồi CSV không cache.

Quyền: chỉ giảng viên hiện sở hữu lớp và admin được đọc/xuất. Sinh viên không được đọc bảng điểm người khác. Exam ID phải thuộc course ID đang truy vấn. Tìm kiếm coi `%`, `_` và `\` là ký tự thường, không cho người dùng mở rộng truy vấn bằng wildcard.

## Thông báo lớp

Giảng viên/admin đăng và sửa thông báo trong tab “Thông báo lớp”. Nội dung hiển thị dạng văn bản, giữ xuống dòng. Form dùng cơ chế nháp sessionStorage theo tài khoản/lớp, tối đa 24 giờ như form bài giảng. Lần tạo có request ID lưu cùng nháp để thử lại sau lỗi không tạo thông báo trùng.

Sinh viên đã đăng ký được xem và tự đánh dấu đã đọc. Trạng thái đọc lưu trên máy chủ theo tài khoản và revision, đồng bộ qua thiết bị. Sửa nội dung tăng revision và hiển thị chưa đọc lại. Hành động đọc/sửa/lưu trữ dùng revision hiện tại; bản cũ trả 409 để tải lại. Thẻ khóa học và tab có số thông báo đang hiển thị chưa đọc; người chưa đăng ký không nhận số này.

Lưu trữ ẩn thông báo khỏi sinh viên; giảng viên/admin xem danh sách lưu trữ và khôi phục được. Không có xóa vĩnh viễn. Thông báo khôi phục được coi là phiên bản mới, cần đọc lại. Khi hủy đăng ký, sinh viên mất quyền đọc/đánh dấu; nếu đăng ký lại có thể đọc các thông báo đang hiển thị của lớp.

Số chưa đọc được cập nhật khi tải danh sách hoặc bấm “Làm mới”. Đây là thông báo trong ứng dụng, chưa có email, push hoặc hẹn giờ đăng.

## API và migration

- `GET /courses/:id/gradebook?exam_id=UUID&q=&status=all&page=1&limit=25` trả items, tổng số kết quả và tổng quan bài kiểm tra. `limit` tối đa 100.
- `GET /courses/:id/gradebook.csv` dùng cùng bộ lọc; bỏ qua page/limit để xuất đủ kết quả.
- `GET/POST /courses/:id/announcements`: danh sách phân trang 10 mục mặc định, tối đa 50; tạo mới cần request_id UUID. `status=archived` chỉ dành cho quản lý lớp.
- `PATCH /announcements/:id` sửa với expected_revision; `POST /announcements/:id/archive` nhận expected_revision và archived boolean; `PUT /announcements/:id/read` nhận revision của nội dung vừa xem.

Migration `Classroom1793664000001` thêm bảng thông báo, trạng thái đọc và index phục vụ truy vấn. Giữ bài làm/điểm cũ. Chạy migration trước backend mới và cập nhật frontend cùng đợt; truy vấn danh sách khóa học mới cần bảng thông báo để tính số chưa đọc.

Không thay đổi phần AI hoặc triển khai AWS trong đợt này.

## Kiểm tra

- `npm test`: 36 backend + 42 frontend tests đạt; build backend TypeScript và frontend TypeScript/Vite đạt.
- `node scripts/classroom.integration.mjs`: 13 kiểm tra trên PGlite riêng, dùng migration thật. Bao gồm roster hiện tại/người đã rời lớp, điểm chưa làm/chờ chấm, trung bình điểm chính thức, tìm ký tự thường, phân trang và trạng thái đọc theo revision/lưu trữ.
- `npm run test:integration`: 265 kiểm tra API + database đạt trong lần chạy cuối. Các trường hợp mới kiểm tra giảng viên khác/sinh viên không đọc/xuất điểm, exam khác course bị từ chối, CSV không bị cắt theo trang và chống formula, trạng thái chờ chấm, lịch sử rời lớp, tạo thông báo chống trùng, read state riêng, bản cũ trả 409, lưu trữ/khôi phục và thu hồi quyền sau hủy đăng ký.
- Browser QA trên lớp mẫu 28 sinh viên: trang 1 có 25 người, trang 2 có 3; CSV tải bằng nút ở trang 2 có đủ 28 dòng dữ liệu. Kiểm tra lọc chờ chấm/đã chấm và hiển thị 8,75 điểm đúng độ chính xác.
- Browser QA hai tài khoản mẫu: giữ/khôi phục nháp thông báo, đăng, đánh dấu đã đọc, sửa thành chưa đọc lại, lưu trữ ẩn khỏi sinh viên và khôi phục hiện lại. Xác nhận lưu trữ dùng modal trong ứng dụng.
- Ảnh local `.data/ux-gradebook.png`, `.data/ux-class-announcements.png`; CSV kiểm thử trong `.data/classroom-browser-export.csv`, không commit. Không dùng dữ liệu lớp production hoặc kiểm thử tải nhiều người đồng thời.
