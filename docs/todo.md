# Danh sách hoàn thiện — cập nhật 12/11/2026

Phạm vi: hoàn thiện chức năng, giữ nguyên AI và chưa triển khai AWS. Runtime trực tiếp bằng Node.js/PGlite khi demo, PostgreSQL đầy đủ khi vận hành. Cấu hình email thật cần được cấp qua môi trường riêng.

- [x] Chốt nội dung đề chung và bảo toàn bài làm cũ khi nâng cấp.
- [x] Lịch sử chấm/sửa điểm, lý do và kiểm tra phiên bản để chống ghi đè.
- [x] Nháp, công bố, thu hồi và lưu trữ đề.
- [x] Đổi mật khẩu, khôi phục qua email và đăng xuất mọi phiên; đã kiểm tra gửi thư tới hộp thư thử cục bộ.
- [x] Tìm bài giảng/tài liệu theo quyền truy cập.
- [x] Lưu trữ/khôi phục khóa học, giữ điểm/ghi chú/bài làm.
- [ ] Hoàn tất bộ kiểm thử giao diện tự động sau khi đổi runtime.
- [ ] Xác minh CI với PostgreSQL 17/pgvector cài trực tiếp và nâng dữ liệu cũ.
- [x] Sao lưu/khôi phục thật bằng PostgreSQL 18 riêng; đối chiếu 26 bảng và byte tài liệu. CI bổ sung kiểm tra vector thật.
- [x] Hướng dẫn theo vai trò, demo và vận hành trực tiếp.

Đang kiểm tra bản cuối. Chưa kích hoạt SMTP thật, chưa triển khai hoặc đổi traffic AWS. Các kết quả cũ trong verification.md có thời điểm riêng; không thay thế kiểm tra bản mới.
