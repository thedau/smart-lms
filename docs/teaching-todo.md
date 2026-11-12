# Sáu luồng giảng dạy — 12/11/2026

- [x] Lịch công bố đáp án và chặn các đường xem sớm.
- [x] Bài tập nộp tệp, hạn nộp/nộp muộn, lịch sử và chấm điểm.
- [x] Thông báo tập trung trong web theo quyền lớp.
- [x] Điểm tổng kết theo trọng số và trạng thái chờ chấm.
- [x] Hỏi đáp theo bài giảng, ghim/đánh dấu đã giải đáp.
- [x] Yêu cầu xem lại điểm và phản hồi có lịch sử.

Đã hoàn thiện sáu luồng và hướng dẫn tại [teaching-workflows.md](teaching-workflows.md). Không thay đổi AI hoặc triển khai AWS.

Đã đạt cục bộ: build, 108 unit tests, 110 kiểm tra chức năng mới, 48 kiểm tra nâng cấp/readiness, ba hành trình giao diện cũ và một hành trình sáu chức năng mới. Diễn tập PostgreSQL 18 khôi phục đúng 37 bảng và byte hai tệp tài liệu/bài nộp; vector trong diễn tập Windows là mảng thử nghiệm. Audit backend/frontend đều 0.

Đang xác nhận bộ API đầy đủ và CI PostgreSQL/pgvector trước khi chốt bằng chứng cuối cùng. Email thật, máy chủ vận hành, nơi sao lưu định kỳ và nghiệm thu người dùng thật vẫn cần cấu hình hoặc phiên làm việc riêng.
