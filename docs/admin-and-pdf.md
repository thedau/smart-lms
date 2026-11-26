# Dashboard và phân quyền

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

Đăng nhập bằng tài khoản quản trị sẽ mở `#/admin`. Tài khoản tự đăng ký luôn có vai trò Sinh viên; không có lựa chọn tự cấp quyền trên màn hình đăng ký.

| Vai trò | Chức năng |
| --- | --- |
| Quản trị viên | Thống kê toàn hệ thống; tìm và lọc người dùng; đổi vai trò; phân công giảng viên; quản lý mọi khóa học. |
| Giảng viên | Dashboard giảng dạy; tạo khóa học; quản lý bài giảng, tài liệu, ngân hàng câu hỏi, đề thi và chấm bài trong các lớp mình phụ trách. |
| Sinh viên | Khám phá và đăng ký khóa học; đọc tài liệu; làm bài; xem kết quả và lộ trình cá nhân; hỏi đáp và tạo câu hỏi tự luyện AI. |

Các trang quản trị nằm ở `#/admin/users` và `#/admin/courses`. Menu thay đổi theo vai trò. Backend kiểm tra quyền độc lập với giao diện; nhập URL hoặc gửi API trực tiếp không bỏ qua được kiểm tra này.

Để giao lớp cho giảng viên:

1. Tài khoản giảng viên đăng ký trên website với email của mình.
2. Admin vào **Người dùng & phân quyền**, tìm email, chọn **Giảng viên** rồi xác nhận.
3. Admin vào **Quản lý khóa học → Phân công giảng viên**, chọn tài khoản và xác nhận.

Không tự đổi vai trò của tài khoản admin đang đăng nhập. Nếu chuyển chủ khóa học thành Sinh viên, cần bàn giao các lớp trước. Thay đổi vai trò thu hồi refresh token; mỗi yêu cầu tiếp theo kiểm tra vai trò hiện tại trong database. Bàn giao lớp giữ nguyên tài liệu, bài giảng, đề thi, bài làm và lượt đăng ký.

Chẩn đoán AI đang tạm ẩn bằng `AI_DIAGNOSTICS_ENABLED = false` trong `frontend/src/features.ts`. Menu, trang chẩn đoán, thông tin nhà cung cấp và lỗi AI trên dashboard không hiển thị; link cũ `#/admin/ai` chuyển về dashboard.

# Xem trước PDF

Trong **Tài liệu → Đọc tài liệu**, PDF mở ở chế độ **PDF gốc**: giữ bố cục, hình ảnh và bảng; có chuyển trang, nhập số trang, phóng to/thu nhỏ, vừa chiều rộng và tải PDF. Mục **Nội dung chữ** cung cấp văn bản trích xuất để đọc bằng công cụ hỗ trợ và ôn tập.

PDF có thể mở ngay sau khi upload, không phải đợi xử lý AI thành công. Ôn tập AI vẫn cần tài liệu ở trạng thái Sẵn sàng. DOCX/TXT tiếp tục dùng nội dung trích xuất.

API `GET /api/v1/documents/:id/preview` yêu cầu đăng nhập và quyền đọc khóa học. File được lấy qua backend từ kho đang cấu hình (local hoặc S3 tương thích), không cần mở public bucket hoặc thêm CORS cho kho lưu trữ. Trình xem PDF.js và worker, font, CMap, WASM đều phục vụ từ frontend; script `frontend/scripts/pdf-assets.mjs` tự chép tài nguyên đúng phiên bản khi chạy `npm run dev` hoặc `npm run build`.

Không có biến môi trường hoặc migration database mới cho thay đổi này. Cần triển khai cả frontend và backend cùng phiên bản.
