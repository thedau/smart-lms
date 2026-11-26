# Demo local trong 10 phút

1. Từ `smart-lms`, chạy `npm install`, `npm run setup`, `npm run dev`. Mở http://127.0.0.1:5173.
2. Chọn tài khoản giảng viên, đăng nhập `teacher@smartlms.local / Demo@12345`.
3. Mở khóa AWS, xem bài giảng, tài liệu, ngân hàng câu hỏi; upload `docs/sample-lesson.txt`, đợi ready.
4. Soạn câu hỏi hoặc nhập JSON theo mẫu, kiểm tra câu nháp và duyệt. Tạo đề với ngày mở/đóng và câu trắc nghiệm/tự luận đã duyệt.
5. Đăng xuất, chọn sinh viên `student@smartlms.local`, cùng mật khẩu. Đăng ký khóa nếu cần; làm bài, nộp, xem điểm tự động và câu tự luận chờ chấm.
6. Đọc tài liệu, ghi chú riêng, đặt câu hỏi cho giảng viên tại bài giảng và xem lộ trình theo chủ đề.
7. Đăng nhập lại giảng viên, mở Kết quả & chấm bài; kiểm tra rubric, nhập điểm và nhận xét, xem lịch sử sửa điểm.
8. Đăng nhập admin `admin@smartlms.local`, xem quản lý vai trò. Đăng ký công khai chỉ tạo sinh viên.


Kịch bản AWS bổ sung: trình bày VPC/RDS private/S3 OAC, gọi HTTPS CloudFront, chạy workflow deploy, xem CloudWatch và chi phí. Chỉ trình bày là đã chạy AWS sau khi triển khai thực tế bằng tài khoản được cấp quyền.

Các luồng đề nháp/công bố, lịch sử sửa điểm, tìm nội dung, lưu trữ lớp và bảo mật tài khoản được mô tả trong [hướng dẫn theo vai trò](user-guide.md).
