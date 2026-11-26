# Lịch bài kiểm tra — đợt 7, ngày 05/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Xem lịch

Mở “Lịch bài kiểm tra” trên thanh điều hướng. Sinh viên thấy bài trong các lớp đang đăng ký; giảng viên thấy lớp hiện phụ trách; admin thấy toàn bộ lớp. Không đưa lớp công khai chưa đăng ký vào lịch của sinh viên. Danh sách chọn lớp và tệp xuất dùng cùng phạm vi quyền; lớp riêng không bị lộ qua bộ lọc hoặc tệp lịch. Rời lớp, bị gỡ thành viên hoặc chuyển giáo viên sẽ thay phạm vi ở lần tải tiếp theo.

Mặc định xem từ hôm nay đến hết ngày thứ 30. Có chọn nhanh 7/30/90 ngày, chọn khoảng ngày tối đa 93 ngày, lọc lớp và trạng thái. Bài xuất hiện nếu khoảng mở bài giao với khoảng ngày đã chọn; bài mở từ trước nhưng vẫn chưa đóng cũng được tính. Ngày kết thúc tính trọn ngày theo múi giờ trình duyệt, được hiển thị ngay trên trang. Bộ lọc và trang nằm trong URL để F5 và Back/Forward giữ đúng lựa chọn.

Danh sách 20 bài/trang, sắp theo hạn cá nhân nếu đã bắt đầu hoặc giờ đóng nếu chưa bắt đầu; dùng thời gian mở và ID làm thứ tự phụ ổn định. API cho phép tối đa 100 bài/trang.

## Trạng thái và thời hạn

Các trạng thái của sinh viên: chưa mở, đang mở, đã đóng, đang làm, hết giờ cần xem bài, chờ chấm, đã chấm. Trạng thái bài đã bắt đầu/nộp được ưu tiên hơn trạng thái chung của đề. Giảng viên/admin chỉ thấy trạng thái mở/đóng của đề, không nhận mã bài làm hoặc thời hạn riêng của một sinh viên từ API lịch.

Giờ trên thẻ có ngày/tháng/năm và giờ/phút. Bài đang làm hiển thị riêng **“Hạn bài của bạn”**, lấy deadline đã lưu trên máy chủ; có thể sớm hơn giờ đóng của đề. Trang lấy giờ máy chủ để xác định trạng thái, tự làm mới mỗi phút khi đang hiển thị và khi cửa sổ nhận focus; có nút làm mới thủ công. Đây không phải đồng hồ đếm ngược liên tục. Trang làm bài tiếp tục dùng đồng hồ và cơ chế lưu đáp án của đợt 4.

“Làm bài kiểm tra” hoặc “Tiếp tục làm bài” mở trang chuẩn bị hiện có; chỉ bắt đầu/tiếp tục khi người học xác nhận tại đó. Bài đã nộp mở kết quả. Bài đang làm nhưng hết giờ có nút “Xem & xác nhận bài”, dùng luồng kết quả hiện có để máy chủ hoàn tất bản đáp án đã lưu. Đọc hoặc xuất lịch không tự tạo lượt làm, nộp bài hay thay điểm.

## Xuất lịch cá nhân

Nút “Xuất lịch (.ics)” tải **toàn bộ kết quả đang lọc**, bỏ qua phân trang. Giới hạn 2.000 bài; vượt giới hạn yêu cầu lọc hẹp hơn, không trả tệp thiếu mục. Request có xác thực và phản hồi không cache. Đổi bộ lọc hoặc rời trang hủy lần tải đang chờ.

Mỗi bài là một sự kiện có UID ổn định, tên bài, tên lớp và thời lượng. Sự kiện biểu diễn khoảng mở đến đóng; bài đang làm dùng hạn cá nhân làm thời điểm kết thúc. Đánh dấu sự kiện không chiếm lịch bận vì đây là khoảng được phép làm bài, không phải lịch học bắt buộc suốt khoảng đó. Tệp không chứa đáp án, token đăng nhập hay mã mời. Nó có thể chứa tên lớp riêng mà người xuất được phép xem.

Tệp dùng thời gian UTC, xuống dòng CRLF, escape văn bản và gấp dòng theo số byte UTF-8, theo [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.1). Có kiểm tra tên tiếng Việt/emoji và nội dung xuống dòng không tạo thêm sự kiện ngoài ý muốn.

Người dùng tự nhập tệp vào ứng dụng lịch hỗ trợ `.ics`. Đây là bản chụp tại thời điểm xuất; không phải đăng ký lịch tự đồng bộ hay gửi email/nhắc việc. Thời hạn trong Smart LMS là nguồn mới nhất. Đã kiểm tra tệp sinh ra và tải qua trình duyệt, chưa kiểm thử nhập trực tiếp vào Google Calendar/Outlook/Apple Calendar; cách xử lý nhập lại trùng UID tùy ứng dụng.

## API và phát hành

- `GET /api/v1/schedule?from=ISO&to=ISO&course_id=UUID&state=all&page=1&limit=20` trả items, total, courses có quyền xem, server_now và thông tin phân trang. `from`/`to` bắt buộc, có offset hoặc Z; khoảng là `[from,to)`, trên 0 và tối đa 93 ngày. `course_id` tùy chọn; lớp không có quyền xem trả danh sách rỗng.
- `state`: all/upcoming/open/closed/in_progress/expired/submitted/graded. Trạng thái bài làm chỉ áp dụng cho sinh viên.
- `GET /api/v1/schedule.ics`: cùng khoảng ngày/lớp/trạng thái; page/limit không giới hạn số mục xuất. Phản hồi `text/calendar; charset=utf-8`, attachment, private/no-store; hơn 2.000 mục trả 409.

Đợt này không thay schema hoặc thêm migration, dùng dữ liệu bài kiểm tra/đăng ký/bài làm hiện có. Các migration từ đợt trước vẫn phải đầy đủ trước khi chạy backend. Cập nhật backend trước hoặc cùng frontend để có API lịch mới. Giữ nguyên phần AI và chưa thực thi triển khai AWS.

## Kiểm tra

- Build backend TypeScript và frontend TypeScript/Vite đạt. `npm test`: 40 backend + 47 frontend tests đạt.
- `node scripts/schedule.integration.mjs`: 12 kiểm tra SQL trên PGlite riêng; bao gồm quyền sinh viên/giảng viên/admin, thu hồi đăng ký/chuyển chủ lớp, ranh giới khoảng ngày, deadline đúng mốc, trạng thái, phân trang không trùng và xuất đủ kết quả. Đọc lịch quá hạn không tự nộp bài.
- `npm run test:integration`: 394 kiểm tra API + database tổng thể đạt. Trường hợp mới xác nhận xác thực, input sai, lớp riêng bị ẩn, xuất đủ hai bài từ trang chỉ có một mục, thông tin tải tệp, không lộ mã/đáp án, deadline cá nhân, trạng thái sau nộp và mất quyền sau gỡ thành viên.
- Browser QA tài khoản sinh viên mẫu: lọc lớp/trạng thái, F5 giữ URL, mở bài qua trang chuẩn bị, hiển thị hạn cá nhân, chọn nhanh 7 ngày, Back về bộ lọc cũ, cảnh báo ngày đảo ngược và tải tệp thành công. Đối chiếu DTEND trong tệp với hạn hiển thị. Viewport 390×844 không tràn ngang.
- Ảnh `.data/ux-schedule.png`, `.data/ux-schedule-mobile.png` và tệp `.data/schedule-browser-export.ics` dùng dữ liệu local, không commit. Không dùng dữ liệu production hoặc kiểm thử tải nhiều người đồng thời.
