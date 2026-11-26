# Use case chính

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

```mermaid
flowchart LR
    T[Giảng viên] --> C[Tạo khóa học và bài giảng]
    T --> Q[Sinh và duyệt câu hỏi]
    T --> E[Tạo đề và xác nhận điểm]
    S[Sinh viên] --> N[Đăng ký khóa học]
    S --> X[Làm bài và xem kết quả]
    S --> R[Hỏi đáp có nguồn]
    S --> P[Xem lộ trình học]
    A[Quản trị viên] --> U[Quản lý vai trò]
```

## UC05 — Sinh câu hỏi

**Tiền điều kiện:** giảng viên sở hữu khóa học; tài liệu đã xử lý thành công; còn quota.

**Luồng chính:** chọn tài liệu và số câu; API kiểm tra quyền, lưu job pending và trả 202; worker đọc đoạn tài liệu, gọi provider, kiểm tra cấu trúc; lưu câu nháp; giao diện polling đến done; giảng viên sửa và duyệt trước khi dùng trong đề.

**Luồng thay thế:** tài liệu chưa sẵn sàng trả lỗi; hết quota trả 429; provider timeout/JSON sai chuyển job failed có thông báo; khởi động lại phát hiện job dở dang để kết thúc trạng thái chờ.

**Hậu điều kiện:** câu hỏi mới có nguồn tài liệu và trạng thái draft; chưa được đưa trực tiếp vào bài thi.

## UC09 — Làm bài

**Tiền điều kiện:** sinh viên đã đăng ký; đề đang mở và có câu đã duyệt.

**Luồng chính:** API tạo hoặc trả lượt hiện có, chụp đề và hạn nộp; giao diện hiển thị đồng hồ; sinh viên chọn đáp án/nhập tự luận rồi nộp; transaction khóa bài, kiểm tra chủ sở hữu/hạn; server tính trắc nghiệm, lưu tự luận chờ chấm; kết quả gồm điểm và trạng thái chấm.

**Luồng thay thế:** chưa đăng ký trả 403; đề chưa mở/đã đóng trả lỗi; nộp lại trả kết quả đã có; câu ngoài đề hoặc đáp án không hợp lệ bị từ chối; bài quá hạn xử lý theo chính sách server, không tin đồng hồ trình duyệt.

**Hậu điều kiện:** mỗi sinh viên có một lượt cho đề; điểm được tính từ dữ liệu server.

## UC11 — Chatbot theo khóa học

**Tiền điều kiện:** có quyền đọc khóa học; có tài liệu ready; còn quota.

**Luồng chính:** hỏi bằng văn bản; API truy xuất top-k có lọc khóa học; ghép ngữ cảnh và câu hỏi có ranh giới dữ liệu; gọi LLM; trả câu trả lời với document_id, tên tệp và chỉ số đoạn; lưu lịch sử.

**Luồng thay thế:** nguồn không đủ thì nói rõ chưa có thông tin; provider lỗi trả thông báo; truy cập khóa học khác bị từ chối trước khi truy xuất.

**Hậu điều kiện:** câu trả lời có nguồn để kiểm tra, không có khả năng tự gọi hành động quản trị.

## UC12 — Chấm tự luận

**Tiền điều kiện:** đã nộp bài; có rubric và điểm tối đa; giảng viên sở hữu khóa học.

**Luồng chính:** tạo grade job; worker gọi provider với bài làm/rubric; validate điểm hữu hạn trong khoảng; lưu phản hồi; giảng viên đọc và sửa/xác nhận điểm; tính lại tổng điểm.

**Luồng thay thế:** provider trả điểm ngoài miền hoặc JSON sai thì job thất bại; giảng viên đã chấm thì không bị AI ghi đè; giảng viên khác không được sửa điểm.

**Hậu điều kiện:** có thể phân biệt người chấm auto, ai, teacher.

## UC13 — Lộ trình học

**Tiền điều kiện:** sinh viên có quyền đọc khóa học.

**Luồng chính:** cộng điểm và điểm tối đa theo topic; dưới60% cần ôn, từ60% đến80% củng cố, trên80% đạt; liên kết bài giảng cùng topic; hiển thị nội dung nên học tiếp.

**Luồng thay thế:** chưa có điểm thì đề nghị học bài nền tảng, không bịa mức thành thạo; bài tự luận chưa chấm được biểu thị là đang chờ.

**Hậu điều kiện:** gợi ý có căn cứ từ kết quả của chính sinh viên.
