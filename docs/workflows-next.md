# Đợt tối ưu quy trình giảng dạy

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

- [x] Trang Việc cần làm theo vai trò, gắn trang tổng quan.
- [x] Lịch chung bài thi/bài tập, xuất ICS và nhắc hạn trong web.
- [x] Tiêu chí chấm bài tập có điểm riêng, tự cộng tổng và lưu lịch sử/phúc khảo.
- [x] Gia hạn riêng từng sinh viên, có lý do và lịch sử.
- [x] Lọc và tải nhiều bài nộp, nhận xét mẫu.
- [x] Sao chép nội dung giảng dạy sang lớp mới.

Đã build cả hai nhóm và đạt 68 kiểm tra mới, 125 kiểm tra hồi quy, 48 kiểm tra readiness cùng 109 unit tests. Hai hành trình giao diện mới đã đạt riêng lẻ. Kiểm tra HTTP mới đạt 29 yêu cầu và 23 đối chiếu, gồm gia hạn/chấm/sửa mẫu/sao chép đồng thời. Diễn tập PostgreSQL 18 khôi phục đúng 42 bảng, hai khung nhìn hạn và byte tệp (50 kiểm tra; vector Windows là mảng thử nghiệm). [CI bản `794ff0e` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43211210932): 109 unit tests, 68 kiểm tra mới, 578 kiểm tra API, sáu hành trình giao diện và khôi phục với pgvector thật. Bộ API cục bộ cũng đạt 579 kiểm tra; số lượt thăm dò tác vụ nền có thể khác nhau giữa các lần chạy. Tiêu chí cấu trúc áp dụng cho bài tập; tiêu chí được giữ nguyên khi đã có bài nộp. Lịch và công việc chỉ lấy lớp có quyền và còn hoạt động; nhắc hạn trong web trước 24 giờ có chống lặp. Nhắc hạn chạy khi dịch vụ ứng dụng đang hoạt động, không gửi email.

Chưa thay đổi AI hoặc triển khai AWS. Các bước email thật, vận hành và nghiệm thu người dùng thật đã tạm hoãn vẫn giữ nguyên.

Hướng dẫn đầy đủ: [course-workflows.md](course-workflows.md).
