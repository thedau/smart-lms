# Cải thiện trải nghiệm — đợt 1, ngày 02/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Đã thực hiện

- HTTP client có thời hạn cho cả kết nối và đọc response: 30 giây cho đăng nhập/dữ liệu thường, 15 giây cho refresh, 90 giây cho upload/preview và 120 giây cho chat AI. Không tự gửi lại thao tác khi mất mạng hoặc timeout; thông báo thao tác ghi có thể đã được xử lý và cần kiểm tra trước khi gửi lại.
- Lỗi mạng/5xx/timeout khi gia hạn không xóa phiên. Refresh 401/403 mới kết thúc phiên; các request đồng thời dùng chung một lần refresh. Phản hồi đến muộn không khôi phục phiên đã đăng xuất hoặc gửi lại thao tác bằng tài khoản khác.
- Trang đăng nhập hiển thị đang xử lý, giải thích khi chờ lâu, cho thử lại sau lỗi và hiện/ẩn mật khẩu. Đọc dữ liệu từ các ô thực tế khi submit để tương thích autofill. Form và nút đổi chế độ bị khóa khi đang gửi. Trên màn hình nhỏ, banner thu gọn để đưa form lên cao.
- Form bài giảng và câu hỏi có bản nháp sessionStorage riêng theo tài khoản/khóa học/loại form/bản ghi. Thời hạn 24 giờ; không lưu mật khẩu. Nháp câu hỏi giữ các trường của cả trắc nghiệm và tự luận khi đổi loại.
- Đóng bằng nút, Escape hoặc backdrop khi đã sửa sẽ có lựa chọn tiếp tục nhập, giữ nháp và đóng, hoặc bỏ thay đổi. Không đóng trong khi đang lưu. Tải lại/đóng tab khi có thay đổi được cảnh báo bằng trình duyệt.
- Nháp được xóa sau khi lưu thành công, bỏ thay đổi, đăng xuất hoặc phiên hết hạn. Nếu nội dung gốc của bản ghi đã thay đổi, không tự áp nháp cũ lên dữ liệu mới. Nháp tạo mới vẫn phục hồi khi giá trị gợi ý, như thứ tự bài giảng tiếp theo, thay đổi.
- Storage bị chặn hoặc hết quota được thông báo; không hiển thị đã lưu khi ghi thất bại. Bản nháp chỉ nằm trong tab, không đồng bộ thiết bị và không thay thế thao tác lưu lên máy chủ.

## Kiểm tra

- `npm test`: 28 backend + 19 frontend tests đạt. Frontend tests kiểm tra deadline ở response body, hủy request, refresh đồng thời, lỗi refresh tạm thời, logout/account-switch race, cách ly/TTL bản nháp, storage bị chặn và nháp tạo mới có default thay đổi.
- `npm run build`: backend TypeScript và frontend TypeScript/Vite đạt.
- Trình duyệt trên database PGlite/pgvector tạm trong bộ nhớ: đăng nhập; đăng nhập sai rồi thử lại; giữ nháp bài giảng qua đóng form/tải lại; lưu lên API rồi mở form mới trống; khôi phục loại câu hỏi/rubric; giữ phương án khi đổi loại; bỏ nháp; đăng xuất rồi đăng nhập lại không còn nháp cũ.
- Đã xem giao diện đăng nhập ở viewport điện thoại 390×844; không tràn ngang. Ảnh kiểm tra nằm trong `.data/ux-draft-restored.png` và `.data/ux-login-mobile.png` (không commit).
- CI chạy thêm frontend tests. Đợt 1 đã push ở `213ba76`; không thực thi triển khai AWS trong đợt này.

## Các đợt tiếp theo

1. Đã thực hiện đợt 2: [học tiếp đúng bài/trang PDF, liên kết từ lộ trình](learning-resume.md).
2. Đã thực hiện đợt 3: [lịch sử chat, ngữ cảnh nhiều lượt và mở nguồn trích dẫn](chat-history.md).
3. Đã thực hiện đợt 4: [trạng thái lưu bài thi, chống ghi đè và đồng bộ đồng hồ](exam-recovery.md).
4. Đã thực hiện đợt 5: [thông báo lớp học, bảng điểm và xuất CSV](classroom-tools.md).
5. Đã thực hiện đợt 6: [lớp riêng bằng mã mời, ghi chú cá nhân và sổ câu sai](personal-study.md).
6. Đã thực hiện đợt 7: [lịch bài kiểm tra, hạn cá nhân và xuất lịch](exam-schedule.md).
7. Đã thực hiện đợt 8: [nhập/xuất ngân hàng câu hỏi và xem trước tệp](question-transfer.md).
8. Đã thực hiện đợt 9: [tiến độ bài giảng của lớp, chi tiết từng sinh viên và CSV](course-progress.md).
9. Đã thực hiện đợt 10: [nháp trình soạn đề, xem trước, sửa cấu hình và tạo bản sao](exam-authoring.md).
