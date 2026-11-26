# Lớp riêng và ôn tập cá nhân — đợt 6, ngày 05/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Lớp riêng và mã mời

Khi tạo khóa học, giảng viên chọn công khai hoặc riêng tư. Trong tab “Thành viên & quyền vào lớp”, chủ lớp/admin có thể đổi chế độ, mở/đóng đăng ký, tạo/đổi/tắt mã mời, tìm thành viên theo tên/email và gỡ đăng ký. Danh sách thành viên phân trang 10 người mặc định.

Lớp riêng không xuất hiện trong danh mục của khách hoặc người chưa tham gia. API chi tiết và nội dung cũng kiểm tra quyền; biết đường dẫn không đủ để đọc lớp. Sinh viên bấm “Tham gia bằng mã mời” trên danh mục và nhập mã phân biệt hoa/thường. Lớp công khai tiếp tục dùng nút đăng ký thông thường; đóng đăng ký chỉ chặn người mới, không chặn thành viên hiện tại.

Mỗi lớp riêng có một mã đang hoạt động, sinh từ 16 byte ngẫu nhiên. Máy chủ chỉ lưu SHA-256; mã đầy đủ chỉ trả trong lần tạo và hiển thị trong hộp thoại, không đưa vào URL hoặc browser storage. Đóng hộp thoại mà chưa giữ mã thì tạo mã mới. Đổi mã, tắt mã, đổi chế độ lớp hoặc mở/đóng đăng ký làm mã cũ hết hiệu lực. Admin đổi giáo viên phụ trách cũng vô hiệu mã cũ và phiên bản cài đặt đang mở của chủ cũ.

Gỡ thành viên giữ bài làm, điểm và ghi chú đã lưu. Người bị gỡ mất quyền đọc nội dung lớp, nhưng có thể tham gia lại nếu còn biết mã đang hoạt động: đổi/tắt mã hoặc đóng đăng ký để ngăn việc này. Mã dùng chung chưa có ngày hết hạn hay giới hạn số lượt; không nên đăng mã công khai.

Cài đặt và mã mời dùng phiên bản để từ chối thao tác từ tab cũ với lỗi 409. Sửa tên/mô tả qua form cũ không tự đổi lớp riêng thành công khai. API trả khóa học không chứa mã hoặc giá trị băm.

## Ghi chú cá nhân

Sinh viên đã đăng ký có tab “Ghi chú của tôi”. Chọn ghi chú chung, bài giảng hoặc tài liệu trong cùng lớp; viết tiêu đề/nội dung, tìm kiếm và mở lại nguồn. Nội dung là văn bản, giữ xuống dòng. API chỉ cho chính sinh viên đọc/sửa; tài khoản sinh viên khác, giảng viên và admin không có quyền xem ghi chú qua API này.

Form giữ nháp trong sessionStorage của tab, riêng theo tài khoản/lớp/ghi chú, tối đa 24 giờ. Nháp tạo mới giữ cả nguồn và request ID để gửi lại cùng lần lưu không tạo trùng. Ghi chú đã lưu nằm trên máy chủ, có thể đọc từ thiết bị khác sau đăng nhập. Sửa dùng revision để tránh hai tab ghi đè; lỗi xung đột yêu cầu tải lại trước khi lưu.

Lưu trữ chuyển ghi chú sang danh sách riêng, có thể khôi phục; không có nút xóa vĩnh viễn. Xóa bài giảng/tài liệu chỉ bỏ liên kết nguồn, giữ nhãn nguồn và nội dung ghi chú. Rời lớp hoặc bị gỡ không xóa ghi chú nhưng chặn đọc/sửa cho đến khi đăng ký lại. Xóa hẳn khóa học hoặc tài khoản vẫn xóa dữ liệu liên quan theo quan hệ database; đây không phải kho sao lưu độc lập.

## Sổ câu sai

Tab “Sổ câu sai” tổng hợp câu trắc nghiệm sai hoặc bỏ trống trong các bài đã nộp của chính sinh viên, từ bản đề đã chốt khi bắt đầu bài thi. Sửa ngân hàng câu hỏi sau đó không thay nội dung ôn tập. Không lấy câu tự luận, câu đúng hay bài đang làm.

Người học chọn lại đáp án, bấm kiểm tra để xem đúng/sai và giải thích, rồi tự đánh dấu “Đã ôn” hoặc “Cần ôn lại”. Trạng thái lưu trên máy chủ riêng theo từng câu trả lời; cùng một câu xuất hiện trong nhiều bài vẫn là nhiều mục. Có tìm nội dung/chủ đề, lọc trạng thái, phân trang 10 mục và mở bài gốc. Tổng số và số đã ôn tính cả lớp, độc lập bộ lọc.

Thử lại và đánh dấu ôn không sửa đáp án hay điểm bài gốc, không tự mở bài thi mới và không gọi AI. Rời lớp chặn đọc sổ câu sai cho tới khi có quyền vào lớp lại.

## API và migration

Tất cả đường dẫn dưới đây có tiền tố `/api/v1`:

- `POST /courses/join`: nhận `{code}` để sinh viên tham gia lớp riêng; gọi lại cùng mã hợp lệ không tạo đăng ký trùng.
- `GET/PATCH /courses/:id/access`: chủ lớp/admin đọc hoặc lưu `{expected_version,visibility,enrollment_open}`; phiên bản là `access_version`.
- `POST /courses/:id/invite` và `/courses/:id/invite/revoke`: nhận `expected_version` là `invite_version`. Chỉ lần tạo trả mã đầy đủ.
- `GET /courses/:id/members?q=&page=1&limit=10`; `DELETE /courses/:id/members/:student`: chủ lớp/admin quản lý đăng ký.
- `GET /courses/:id/notes?status=active&q=&page=1&limit=10`; `status=archived` để xem lưu trữ. `POST` cùng đường dẫn nhận title, body, request_id UUID, tùy chọn lesson_id hoặc document_id.
- `PATCH /study-notes/:id`: title, body, expected_revision. `POST /study-notes/:id/archive`: expected_revision và archived boolean.
- `GET /courses/:id/wrong-answers?review=unreviewed&q=&page=1&limit=10`: review nhận all/reviewed/unreviewed. `PUT /wrong-answers/:id/review`: reviewed boolean, ID là câu trả lời trong bài đã nộp.

Các danh sách trên giới hạn tối đa 50 mục/trang; ký tự `%`, `_`, `\` trong tìm kiếm được coi là ký tự thường. Các API ghi chú và sổ câu sai yêu cầu vai trò sinh viên và quyền vào lớp hiện tại.

Migration `PersonalStudy1793836800000` thêm cột quyền vào lớp, bảng/index ghi chú và trạng thái ôn tập. Lớp cũ mặc định công khai và mở đăng ký, giữ đăng ký, bài làm và điểm hiện có. Chạy migration **trước backend mới**, cập nhật frontend cùng đợt. Với backend đã build: `npm run migration:run:prod --prefix backend`, dùng cấu hình database đích. API chỉ tự chạy migration khi đặt `RUN_MIGRATIONS=true`; mặc định cần chạy lệnh riêng. Sao lưu database trước khi phát hành; không có migration down xóa dữ liệu cá nhân.

## Kiểm tra

- Build backend TypeScript và frontend TypeScript/Vite đạt; `npm test` đạt 38 backend + 44 frontend tests.
- `node scripts/personal-study.integration.mjs`: 12 kiểm tra trên PGlite riêng bằng migration thật; bao gồm lọc lớp riêng, mã/đăng ký, nguồn đúng lớp, cách ly ghi chú, giữ ghi chú khi xóa nguồn, snapshot câu sai và bộ lọc ôn tập.
- Bộ API tổng thể bổ sung kiểm tra quyền khách/sinh viên/chủ lớp/admin, đổi/tắt mã và chuyển giáo viên, xung đột phiên bản, gửi ghi chú lặp, lưu trữ/khôi phục, mất quyền sau gỡ thành viên và giữ điểm gốc. Kết quả lần chạy cuối ghi tại [verification.md](verification.md).
- Browser QA hai tài khoản mẫu: lớp riêng bị ẩn trước khi nhập mã; giữ/khôi phục nháp và lưu ghi chú bài giảng/tài liệu; mở đúng nguồn; lưu trữ/khôi phục; gỡ thành viên chặn truy cập, mã cũ bị từ chối và mã mới vào lại giữ ghi chú. Sổ câu sai dùng nội dung đề cũ, đánh dấu đã ôn còn sau F5; bài gốc vẫn 0/10 sau thử lại đúng.
- Ảnh local `.data/ux-personal-notes.png`, `.data/ux-wrong-book.png` không commit. QA dùng PGlite/pgvector tạm, không dùng dữ liệu production hoặc kiểm thử tải. Giữ nguyên phần AI và chưa thực thi triển khai AWS.
