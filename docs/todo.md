# Danh sách hoàn thiện — cập nhật 12/11/2026

Phạm vi: hoàn thiện chức năng, giữ nguyên AI và chưa triển khai AWS. Runtime trực tiếp bằng Node.js/PGlite khi demo, PostgreSQL đầy đủ khi vận hành. Cấu hình email thật cần được cấp qua môi trường riêng.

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
