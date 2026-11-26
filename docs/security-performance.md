# Bảo mật và hiệu năng — 13/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Thay đổi bảo mật

- Đăng nhập giữ giới hạn IP 20 yêu cầu/phút và bổ sung bộ đếm theo email chuẩn hóa, dùng khóa SHA-256 trong PostgreSQL. Tối đa 10 lượt thử chưa được xác nhận thành công trong cửa sổ 5 phút. Khóa được đặt trước khi so mật khẩu để các yêu cầu đồng thời không vượt giới hạn; thành công chỉ xóa đúng phiên bản bộ đếm của lượt đó. Email không tồn tại đi cùng đường kiểm tra và cùng thông báo. Bộ đếm tồn tại qua lần khởi động lại và dùng chung khi các tiến trình cùng dùng một database.
- Hạn chế này có thể khiến chủ email phải chờ nếu người khác cố tình thử nhiều lần. Cửa sổ tự hết sau 5 phút, không khóa vĩnh viễn. Giới hạn IP và kiểm tra mật khẩu vẫn được giữ. Đây không phải MFA hoặc biện pháp chặn mọi kiểu tấn công đăng nhập.
- Dọn theo lô tối đa 1.000 bộ đếm quá một ngày và 1.000 refresh token hết hạn quá một ngày, mỗi 10 phút, không phụ thuộc SMTP. Không xóa token còn hạn.
- Liên kết tải **tài liệu lưu cục bộ** có mục đích JWT riêng, thuật toán cố định, hạn 5 phút, ID tài liệu/người dùng và phiên bản phiên đăng nhập. Máy chủ đối chiếu phiên bản hiện tại và quyền vào lớp mỗi lần tải. Đổi/khôi phục mật khẩu hoặc đăng xuất mọi phiên làm liên kết cũ không còn dùng được. Liên kết cục bộ đã tạo bởi bản cũ không có các trường bảo vệ mới sẽ bị từ chối; mở lại nút tải để lấy liên kết mới. Liên kết tải trực tiếp từ dịch vụ lưu trữ bên ngoài giữ hành vi/hạn riêng hiện có; thay đổi này không bổ sung thu hồi cho các URL đó.
- Giới hạn yêu cầu và mã theo dõi được áp dụng trước khi phân tích JSON. JSON hỏng/quá lớn trả lỗi 400/413 rõ ràng; không ghi thông báo parser có thể chứa mảnh mật khẩu/nội dung gửi lên vào log. Giới hạn nội dung 256 KB không đổi.

## Hiệu năng

Các màn hình lớp, bài thi, lịch, quản trị, kết quả và trò chuyện tải mã khi mở. Thẻ lớp và biểu mẫu tạo/sửa lớp dùng chung được tách ra để màn hình đăng nhập/tổng quan không kéo toàn bộ màn hình lớp vào gói ban đầu. Nếu tải một màn hình thất bại, điều hướng vẫn còn và người dùng có nút tải lại bản mới.

Build cục bộ: JavaScript ban đầu **308.522 byte**, gzip **95.372 byte**. Bản UI trước khoảng 506 KB/145 KB gzip; giảm khoảng 39% dung lượng mã gốc và 34% gzip. Đây là số đo dung lượng mã, không phải cam kết thời gian tải hay điểm Lighthouse trên mạng thật. Kiểm tra build cộng cả các phần nhập tĩnh và giới hạn ở 350.000 byte/110.000 byte gzip; PDF và màn hình nặng phải nằm ngoài gói ban đầu.

Tổng quan lọc lớp đang hoạt động mà người dùng phụ trách/tham gia ngay trong SQL, trước khi tính số bài/tài liệu/tiến độ. Dữ liệu trả về được đối chiếu với quy tắc cũ cho cả admin, teacher, student và người chưa tham gia lớp. Trong fixture 502 lớp công khai đang hoạt động, sinh viên chỉ tham gia 1 lớp, phần thống kê tương quan được giới hạn ở lớp đó; `EXPLAIN ANALYZE` ghi nhận số lần chạy các thống kê tương quan giảm từ 2.511 xuống 6. Đây là phép đo công việc truy vấn trên fixture, không phải hệ số tăng tốc thời gian trên dữ liệu vận hành. Không thêm cache dữ liệu học tập/quyền vào lớp.

Migration `SecurityPerformance1794614400000` tạo bảng bộ đếm đăng nhập và chỉ mục cho tra cứu lớp theo giảng viên, ghi danh/tiến độ theo sinh viên, bài thi theo lớp/trạng thái và refresh token theo người dùng/hạn. Thêm chỉ mục tăng dung lượng lưu và chi phí ghi; chưa có số đo tải máy chủ vận hành. Migration có thể chờ khóa trên database đang hoạt động, cần chọn thời điểm phù hợp khi triển khai thật. Chưa chạy migration lên môi trường vận hành.

## Kiểm tra

- Build backend/frontend; audit runtime backend/frontend: 0 cảnh báo được báo cáo.
- 111 unit tests; 28 kiểm tra database mới; 30 đối chiếu HTTP mới.
- Hồi quy: 125 giảng dạy, 68 workflow và 48 readiness.
- Đã kiểm tra bản đóng gói trên trình duyệt: đăng nhập không tải mã màn hình lớp/quản trị/thi/PDF; mô phỏng tải màn hình thất bại có nút phục hồi; mở lại lớp và biểu mẫu điện thoại thành công.
- Toàn bộ 8 hành trình giao diện trên Windows đã đạt (7,9 phút); Chromium/Linux cũng đạt cả 8 (7,8 phút). [CI bản `7534243` đã đạt](https://github.com/thedau/smart-lms/actions/runs/43355734349), gồm 608 kiểm tra API và 51 kiểm tra sao lưu/khôi phục đủ 43 bảng/tài liệu/pgvector thật. Chi tiết trong [verification.md](verification.md).

Lệnh kiểm tra bổ sung: `node scripts/security-performance.integration.mjs` sau khi build backend, `node scripts/check-frontend-budget.mjs` sau khi build frontend. Các kiểm tra HTTP mới chạy ở cuối `scripts/integration.mjs`, giữ nguyên hạn mức API thực. Luôn chỉ định `TEST_API_URL` của môi trường kiểm thử khi chạy kiểm tra API.

Tham khảo thiết kế: [OWASP về giới hạn đăng nhập và rủi ro khóa tài khoản](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#login-throttling), [React lazy](https://react.dev/reference/react/lazy), [chỉ mục nhiều cột của PostgreSQL](https://www.postgresql.org/docs/current/indexes-multicolumn.html).
