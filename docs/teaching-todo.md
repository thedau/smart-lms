# Sáu luồng giảng dạy — 12/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

- [x] Lịch công bố đáp án và chặn các đường xem sớm.
- [x] Bài tập nộp tệp, hạn nộp/nộp muộn, lịch sử và chấm điểm.
- [x] Thông báo tập trung trong web theo quyền lớp.
- [x] Điểm tổng kết theo trọng số và trạng thái chờ chấm.
- [x] Hỏi đáp theo bài giảng, ghim/đánh dấu đã giải đáp.
- [x] Yêu cầu xem lại điểm và phản hồi có lịch sử.

Đã hoàn thiện sáu luồng và hướng dẫn tại [teaching-workflows.md](teaching-workflows.md). Không thay đổi AI hoặc triển khai AWS.

Đã đạt cục bộ: build, 108 unit tests, 125 kiểm tra chức năng mới, 48 kiểm tra nâng cấp/readiness, bốn hành trình giao diện desktop/mobile. Diễn tập PostgreSQL 18 khôi phục đúng 37 bảng và byte hai tệp tài liệu/bài nộp; vector trong diễn tập Windows là mảng thử nghiệm. Audit backend/frontend đều 0.

Bộ API đầy đủ cục bộ đã đạt 554 kiểm tra. [CI bản `cf2316c` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43202422323), gồm 554 kiểm tra API, bốn luồng giao diện và khôi phục với pgvector thật. Email thật, máy chủ vận hành, nơi sao lưu định kỳ và nghiệm thu người dùng thật vẫn cần cấu hình hoặc phiên làm việc riêng.
