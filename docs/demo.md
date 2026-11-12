# Demo local trong 10 phút

1. Từ `smart-lms`, chạy `npm install`, `npm run setup`, `npm run dev`. Mở http://127.0.0.1:5173.
2. Chọn tài khoản giảng viên, đăng nhập `teacher@smartlms.local / Demo@12345`.
3. Mở khóa AWS, xem bài giảng, tài liệu, ngân hàng câu hỏi; upload `docs/sample-lesson.txt`, đợi ready.
4. Sinh câu hỏi từ tài liệu, xem nhãn demo, sửa câu nháp và duyệt. Tạo đề với ngày mở/đóng và câu trắc nghiệm/tự luận đã duyệt.
5. Đăng xuất, chọn sinh viên `student@smartlms.local`, cùng mật khẩu. Đăng ký khóa nếu cần; làm bài, nộp, xem điểm tự động và câu tự luận chờ chấm.
6. Hỏi trợ lý “Amazon S3 private bucket là gì?”, mở nguồn trích dẫn. Xem lộ trình theo chủ đề.
7. Đăng nhập lại giảng viên, mở Kết quả & chấm bài; chạy gợi ý AI; kiểm tra rubric, sửa/xác nhận điểm. AI đề xuất không tự trở thành điểm chính thức.
8. Đăng nhập admin `admin@smartlms.local`, xem quản lý vai trò. Đăng ký công khai chỉ tạo sinh viên.

AI local sử dụng quy tắc và embedding từ khóa để kiểm tra luồng, không phải LLM. Để đánh giá mô hình thật, làm theo `ai-evaluation.md` và cấu hình provider qua quy trình backend riêng.

Kịch bản AWS bổ sung: trình bày VPC/RDS private/S3 OAC, gọi HTTPS CloudFront, chạy workflow deploy, xem CloudWatch và chi phí. Chỉ trình bày là đã chạy AWS sau khi triển khai thực tế bằng tài khoản được cấp quyền.

Các luồng đề nháp/công bố, lịch sử sửa điểm, tìm nội dung, lưu trữ lớp và bảo mật tài khoản được mô tả trong [hướng dẫn theo vai trò](user-guide.md).
