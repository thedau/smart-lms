# Đăng Bài 1 và ôn tập AI

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Chuẩn bị tài khoản

Đăng ký trên Smart LMS luôn tạo sinh viên. Sinh viên không thể upload tài liệu, cấp vai trò hoặc ghi vào ngân hàng câu hỏi. Không bật SEED_DEMO trên website công khai.

Nếu chủ dự án chưa có quản trị viên: mở SQL Editor của database Neon đang dùng cho backend, mở `deploy/bootstrap-first-admin.sql`, thay duy nhất email placeholder bằng email tài khoản đã đăng ký của mình và chạy toàn bộ script. Script cấp quyền quản trị hệ thống, chỉ thực hiện bởi chủ database cho tài khoản mình quản lý; nó dừng nếu đã có admin hoặc email không tồn tại. Không chạy script với tài khoản người lạ. Không cần đổi mật khẩu hoặc đưa DATABASE_URL/API key vào chat.

Đăng xuất và đăng nhập lại tài khoản vừa cấp quyền. Để có đủ hai vai trò phục vụ kiểm thử, tạo một tài khoản riêng cho giảng viên qua trang đăng ký rồi dùng tài khoản admin mở Quản lý người dùng, đổi tài khoản mới sang Giảng viên. Dùng một tài khoản sinh viên riêng để tự luyện; tài khoản đã cấp admin không còn là sinh viên. Không tự cấp giảng viên qua form đăng ký.

## Giảng viên

1. Đăng nhập giảng viên → Khóa học của tôi → Tạo khóa học: `Điện toán đám mây`.
2. Trong Bài giảng, thêm `Bài 1 — Tổng quan điện toán đám mây`, chủ đề `Tổng quan điện toán đám mây`, nội dung giới thiệu mục tiêu và hướng dẫn đọc tài liệu. Có thể bổ sung nội dung giảng dạy theo nhu cầu.
3. Tài liệu → upload file Bài 1 PDF do chủ dự án cung cấp. Chờ Sẵn sàng; nếu Xử lý thất bại, đọc thông báo lỗi. PDF này trích được chữ; không cần OCR. Không đưa PDF hoặc nội dung của nó vào Git.
4. Đọc tài liệu mở nội dung chữ trong website. Tải file gốc để xem đầy đủ hình ảnh và định dạng PDF. Ngân hàng câu hỏi → Tạo bằng AI tiếp tục tạo câu nháp để giảng viên kiểm tra và duyệt cho bài kiểm tra chính thức.

## Sinh viên

1. Đăng nhập sinh viên → Khám phá khóa học → Điện toán đám mây → Đăng ký học.
2. Bài giảng: đọc hướng dẫn, đánh dấu hoàn thành sau khi học. Tài liệu: chọn Đọc tài liệu hoặc tải PDF gốc.
3. Trong Tài liệu chọn Ôn tập AI ở Bài 1, hoặc vào tab Ôn tập AI và chọn đúng file. Chọn 3, 5 hoặc 10 câu; chủ đề có thể là `Đặc trưng điện toán đám mây` hoặc `IaaS, PaaS và SaaS`; để trống để ôn tổng quan.
4. Tạo câu hỏi ôn tập → chọn một đáp án cho mọi câu → Kiểm tra đáp án. Kết quả hiển thị số câu đúng, đáp án và giải thích. Có thể Làm lại bộ này hoặc tạo bộ mới.
5. Bộ câu hỏi gần nhất được khôi phục trong cùng phiên tab trình duyệt. Đáp án có trong kết quả riêng để tự học; đây không phải cơ chế chống gian lận cho bài thi. Câu hỏi/điểm luyện tập không ghi vào ngân hàng câu hỏi, bài nộp hoặc điểm môn học.

Mỗi lần tạo bộ câu hỏi dùng một tác vụ trong giới hạn AI hằng ngày của tài khoản; trên provider Gemini sẽ sử dụng quota API của project. Chưa có quyền truy cập tài khoản giảng viên/API key nên kiểm thử local dùng provider theo quy tắc; phải kiểm tra một lần trên môi trường thật sau khi upload.

## Phân quyền và xử lý lỗi

- Chỉ sinh viên có quyền xem khóa học mới được tạo bộ luyện tập; backend kiểm tra lại quyền trước khi worker gọi AI. File phải thuộc đúng khóa học và đã ready. Giới hạn 1–10 câu cho mỗi yêu cầu.
- Kết quả tác vụ chỉ chủ tác vụ hoặc admin xem được. Sinh viên khác và giảng viên không đọc bộ riêng qua ID tác vụ; quyền của ngân hàng câu hỏi/đề thi vẫn giữ nguyên.
- Nếu AI lỗi hoặc hết quota, giao diện hiển thị tác vụ thất bại để người dùng thử lại. Nếu mất kết nối khi theo dõi tác vụ, bấm Thử lại để tiếp tục theo dõi, không tạo thêm tác vụ.
