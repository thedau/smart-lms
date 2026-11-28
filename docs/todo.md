# Danh sách hoàn thiện — cập nhật 28/11/2026

Phạm vi hiện tại: hoàn thiện chức năng LMS, đã gỡ AI theo yêu cầu ngày 26/11/2026 và chưa triển khai AWS. Runtime trực tiếp bằng Node.js/PGlite khi demo, PostgreSQL đầy đủ khi vận hành. Cấu hình email thật cần được cấp qua môi trường riêng.

- [x] Chốt nội dung đề chung và bảo toàn bài làm cũ khi nâng cấp.
- [x] Lịch sử chấm/sửa điểm, lý do và kiểm tra phiên bản để chống ghi đè.
- [x] Nháp, công bố, thu hồi và lưu trữ đề.
- [x] Đổi mật khẩu, khôi phục qua email và đăng xuất mọi phiên; đã kiểm tra gửi thư tới hộp thư thử cục bộ.
- [x] Tìm bài giảng/tài liệu theo quyền truy cập.
- [x] Lưu trữ/khôi phục khóa học, giữ điểm/ghi chú/bài làm.
- [x] Bộ kiểm thử giao diện tự động desktop/mobile đạt sau khi đổi runtime.
- [x] CI đạt với PostgreSQL 17/pgvector cài trực tiếp, nâng dữ liệu cũ và 515 kiểm tra API.
- [x] Sao lưu/khôi phục thật bằng PostgreSQL 18 riêng; đối chiếu 26 bảng và byte tài liệu. CI cũng đạt với vector thật.
- [x] Hướng dẫn theo vai trò, demo và vận hành trực tiếp.

Đã hoàn tất kiểm tra mã nguồn và CI: [kết quả chạy](https://github.com/thedau/smart-lms/actions/runs/43152077044). Chưa kích hoạt SMTP thật, chưa triển khai hoặc đổi traffic AWS. Các kết quả cũ trong verification.md có thời điểm riêng; không thay thế kiểm tra bản mới.

## Đợt tiếp theo — bảo mật và nghiệm thu

- [x] Xử lý ba cảnh báo moderate: backend audit hiện báo 0; giữ TypeORM, cập nhật phụ thuộc đã vá và bổ sung kiểm tra tương thích.
- [x] Nghiệm thu tự động lớp riêng, tài liệu, hai sinh viên, ghi chú riêng, bài thi, chấm điểm và thu hồi phiên: ba hành trình trình duyệt đạt cục bộ.
- [x] CI đạt toàn bộ cho bản cập nhật thư viện và nghiệm thu: [kết quả](https://github.com/thedau/smart-lms/actions/runs/43155151073).
- [ ] Nghiệm thu có giảng viên/sinh viên thật và dữ liệu đã ẩn danh: cần phiên xác nhận thực tế.
- Tạm hoãn theo yêu cầu: email thật, kiểm tra máy chủ vận hành và cấu hình nơi lưu bản sao định kỳ.

Chi tiết: [thư viện](security-dependencies.md), [nghiệm thu](acceptance.md). Chưa coi các bước tạm hoãn là đã hoàn thành.

## Đợt sáu chức năng giảng dạy

- [x] Lịch công bố đáp án/điểm và bảo vệ kết quả chưa công bố.
- [x] Bài tập nộp tệp, nháp riêng, nộp lại và lịch sử chấm.
- [x] Thông báo tập trung trong web.
- [x] Tổng kết theo trọng số, giữ trạng thái chờ đủ điểm.
- [x] Hỏi đáp gắn bài giảng, ghim/khóa/đánh dấu giải đáp.
- [x] Yêu cầu xem lại điểm và quyết định có lưu vết.

Chi tiết và bằng chứng bản cuối: [teaching-todo.md](teaching-todo.md), [verification.md](verification.md). Những bước vận hành và nghiệm thu thật đã ghi tạm hoãn ở trên vẫn giữ nguyên trạng thái.

## Đợt nối quy trình và công cụ lớp học

- [x] Trang Việc cần làm và khối công việc trên tổng quan.
- [x] Lịch chung bài thi/bài tập, ICS và nhắc hạn trong web.
- [x] Chấm bài tập theo tiêu chí, lịch sử và phúc khảo theo điểm thành phần.
- [x] Gia hạn riêng cho bài thi/bài tập, đồng bộ hạn và bảo vệ thời điểm công bố đáp án.
- [x] Lọc/CSV/ZIP các lần nộp chính thức và nhận xét mẫu.
- [x] Sao chép nội dung lớp thành lớp riêng mới, giữ dữ liệu học viên ở lớp gốc.

Hướng dẫn và bằng chứng: [course-workflows.md](course-workflows.md), [workflows-next.md](workflows-next.md), [verification.md](verification.md).

## Cải thiện UI/UX — 12/11/2026

- [x] Phân nhóm điều hướng trong lớp, bộ chọn mục trên điện thoại và điều hướng bằng bàn phím.
- [x] Menu lớp gọn hơn; giữ nguyên quyền và các điều kiện bảo vệ dữ liệu.
- [x] Menu điện thoại và hộp thoại quản lý tiêu điểm, khóa nền, trạng thái đang gửi và thông báo lỗi.
- [x] Làm rõ việc cần làm, trạng thái tải/lỗi và bố cục danh sách bài nộp.
- [x] Chọn bài theo trang, đếm lựa chọn, bỏ chọn và chỉ bật tải khi đã chọn.

Hướng dẫn thao tác: [user-guide.md](user-guide.md). Kết quả kiểm tra được ghi trong [verification.md](verification.md).

## Bảo mật và hiệu năng — 13/11/2026

- [x] Giới hạn đăng nhập theo email trong database, kiểm tra đồng thời và dọn bộ đếm cũ.
- [x] Ràng buộc liên kết tải cục bộ với phiên đăng nhập; giữ kiểm tra quyền vào lớp.
- [x] Xử lý JSON lỗi/quá lớn mà không đưa nội dung nhạy cảm vào log.
- [x] Tách mã theo màn hình, phục hồi khi tải màn hình lỗi và kiểm tra ngân sách gói tải.
- [x] Lọc phạm vi tổng quan trước khi tính thống kê và bổ sung chỉ mục phù hợp.

Chi tiết, giới hạn và cách kiểm tra: [security-performance.md](security-performance.md).

## Mục 1–5 — phiên, tệp, danh mục và tải lớp học

- [x] Quản lý phiên theo thiết bị; thu hồi access/refresh/liên kết tải cục bộ theo phiên.
- [x] Kiểm tra DOCX sâu, cập nhật bộ đọc PDF, giới hạn dung lượng/thời gian và xử lý bằng tiến trình con.
- [x] Tìm kiếm/sắp xếp/phân trang danh mục tại máy chủ bằng cursor.
- [x] Giới hạn ZIP/tài liệu đồng thời, slot chung và phản hồi khi bận.
- [x] Đo mô phỏng 20 sinh viên và Web Vitals trên bản đóng gói desktop/mobile.

Chi tiết và giới hạn: [classroom-scale.md](classroom-scale.md). Đăng nhập đồng thời và INP điện thoại còn dư địa cải thiện; chưa có số đo máy chủ vận hành hoặc nghiệm thu người dùng thật.

## Bỏ AI, tập trung LMS — 26/11/2026

- [x] Gỡ chatbot, sinh câu hỏi/ôn tập/chấm gợi ý và chẩn đoán AI khỏi giao diện/API.
- [x] Tách xử lý tài liệu thành hàng đợi độc lập, giữ giới hạn xử lý tệp và kiểm tra quyền.
- [x] Bỏ cấu hình model và quyền Bedrock; database mới không cần pgvector.
- [x] Bảo toàn dữ liệu học tập cũ và kiểm thử migration.
- [x] Giữ soạn/nhập câu hỏi, thi, bài tập, chấm điểm, hỏi đáp giảng viên, tiến độ và các công cụ lớp học.
- [x] Kiểm chứng bản phát hành trên [CI Linux](https://github.com/thedau/smart-lms/actions/runs/45776576961): 97 unit, 10 UI, 565 API, 54 kiểm tra backup/restore và 30 kiểm tra chuyển đổi/tài liệu.
- Chi tiết: [verification.md](verification.md). Các bước vận hành thật đã hoãn vẫn chưa thực hiện.

## Chấm tự luận và nhập Excel/CSV — 27/11/2026

- [x] Rubric thành phần, quy đổi điểm và giữ lịch sử theo snapshot.
- [x] Nháp nhận xét riêng và lưu/chấm tiếp trong câu/bài của cùng đề.
- [x] Nhập CSV UTF-8 và Excel .xlsx, tải mẫu, báo lỗi theo dòng, xác nhận trước khi lưu.
- [x] Giới hạn xử lý tệp và giữ kiểm tra quyền/phiên bản/receipt.
- [x] Chặn phản hồi tải bài đến muộn điều hướng sau khi đã rời màn hình.
- [x] [CI Linux đạt](https://github.com/thedau/smart-lms/actions/runs/45977248819): 100 unit, 11 UI, 49 kiểm tra mới và 566 kiểm tra API PostgreSQL.
- [x] Trộn thứ tự câu/đáp án theo lượt sinh viên; tiếp tục bài giữ nguyên đề đã nhận.
- [x] Báo cáo mô tả từng phiên bản câu: đúng, bỏ trống, lựa chọn gốc A–D, tự luận chờ/đã chấm và CSV có bộ lọc.
- [ ] Tối ưu phản hồi thao tác điện thoại dựa trên đo INP và kiểm thử người dùng trong đợt tiếp theo.

Chi tiết và giới hạn: [teaching-efficiency.md](teaching-efficiency.md).

## Trộn đề và phân tích — 27/11/2026

- [x] Hai tùy chọn trộn độc lập, mặc định tắt; giữ lựa chọn khi sao chép đề/lớp.
- [x] Phân quyền báo cáo giảng viên/admin, không đưa bài đang làm hoặc câu trả lời tự luận vào thống kê.
- [x] Tổng hợp từ nội dung đã chốt; quy phương án trộn về đáp án gốc, tách phiên bản lịch sử.
- [x] Bộ lọc, phân trang, xuất CSV giới hạn dung lượng và chống công thức bảng tính.
- [x] Luồng trình duyệt làm/tiếp tục/nộp/xem báo cáo và bố cục điện thoại.
- [x] [CI Linux đạt](https://github.com/thedau/smart-lms/actions/runs/45991075772): 105 unit, 108 kiểm tra mới, 12 UI, 627 API và 54 kiểm tra backup/restore.

Chi tiết và giới hạn: [exam-insights.md](exam-insights.md). Trạng thái kiểm chứng cuối ghi tại [verification.md](verification.md).

## Chuẩn bị AWS không có tên miền — 28/11/2026

- [x] CloudFront VPC origin, URL HTTPS AWS cấp sẵn, website mặc định disabled và kiểm tra binding nhóm AWS quản lý trước công khai.
- [x] Cấu hình runtime AWS chặt hơn, sửa IP sau proxy, log/host metrics, log rotation và quyền đọc release cho service.
- [x] Chuyển đủ tài liệu và tệp bài nộp/lịch sử sang S3, xác minh SHA-256, giữ nguồn và chống ghi đè.
- [x] Preflight chỉ đọc, smoke test revision frontend/backend, giữ assets cũ và xuất bản index cuối.
- [x] Danh sách dịch vụ, trình tự triển khai, sao lưu, rollback và dọn tài nguyên.
- [x] [CI Linux đạt](https://github.com/thedau/smart-lms/actions/runs/46119136585): 27 kiểm tra template, 14 nginx thật, 16 migration tệp, 12 UI và 628 API; deploy AWS tắt.
- [ ] Đăng nhập AWS mới, xác nhận gói/credit/quota/quyền và change set trên project thật.
- [ ] Chủ dự án thực thi hạ tầng, cấu hình bí mật riêng, kiểm tra EC2/RDS/S3/log/restore thật và nghiệm thu trước đổi traffic.

Chi tiết: [dịch vụ AWS](aws-services.md), [triển khai](aws-deployment.md). Không thêm AI/Docker; chưa tạo tài nguyên AWS.
