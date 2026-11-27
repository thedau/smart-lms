# Trộn đề và phân tích câu hỏi — 27/11/2026

## Soạn và trộn đề

Trong lớp → Bài kiểm tra → Tạo bài kiểm tra hoặc Chỉnh sửa đề. Chọn câu đã duyệt; bộ lọc có từ khóa, loại câu và chủ đề. Hai tùy chọn độc lập là **Trộn thứ tự câu hỏi cho từng lượt làm** và **Trộn thứ tự đáp án trắc nghiệm**. Mặc định đều tắt, kể cả khi nâng cấp đề cũ.

Tất cả sinh viên nhận cùng bộ câu và điểm. Khi sinh viên bắt đầu, máy chủ tạo thứ tự riêng từ bản đề đã chốt và lưu cùng lượt làm. Tải lại trang rồi chọn **Bắt đầu / tiếp tục làm bài** giữ nguyên thứ tự, lựa chọn và thời hạn của lượt đó. Thứ tự ngẫu nhiên có thể trùng giữa hai người; đây không phải cơ chế bảo đảm mỗi người có một mã đề duy nhất.

Khi trộn đáp án, các phương án được gán lại A–D và chấm theo đúng phương án đã hiển thị. Trước khi bật, giảng viên cần kiểm tra nội dung câu hỏi và giải thích: tránh “cả A và B”, “phương án C” hoặc phụ thuộc vào thứ tự câu khác. Hệ thống không tự viết lại nội dung. Bản xem trước của giảng viên dùng thứ tự gốc.

Đề đã có lượt làm không được sửa cấu hình. Tạo bản sao để thay đổi; bản sao đề/lớp giữ lựa chọn trộn nhưng không mang bài làm hoặc điểm cũ. Bản sao lớp vẫn là đề nháp và chốt nội dung từ ngân hàng đã sao chép khi công bố.

## Đọc báo cáo

Giảng viên phụ trách hoặc admin mở **Phân tích câu hỏi** trong menu lớp, hoặc nút cùng tên trên thẻ đề. Chọn bài kiểm tra, lọc từ khóa, chủ đề chính xác, loại câu và cách sắp xếp. Mỗi trang tối đa 25 phiên bản câu; giao diện dùng 10.

- Tổng quan cho biết số lượt bắt đầu, đang làm, đã nộp và bài còn chờ chấm. Tổng quan độc lập với bộ lọc câu.
- Chỉ bài đã nộp/chấm được tính vào số liệu câu hỏi. Bài đang làm, kể cả chưa xác nhận hết giờ, được hiển thị riêng và không tự nộp khi đọc báo cáo.
- Với trắc nghiệm: số đúng, tỷ lệ đúng, bỏ trống và số lượt chọn từng phương án. Mẫu số là số bài đã nộp có phiên bản câu đó, bao gồm bài bỏ trống. Lựa chọn không phải A–D được đếm riêng và tính sai.
- Các đáp án đã trộn được quy về A–D của đề gốc trước khi cộng số lượt. Tỷ lệ đúng dựa trên lựa chọn và đáp án đã chốt, độc lập với điều chỉnh điểm.
- Với tự luận: đã trả lời/bỏ trống, đã chấm/chờ chấm và điểm trung bình theo phần trăm điểm tối đa. Trung bình chỉ tính câu đã chấm, không tự coi câu chờ chấm là điểm 0.
- Câu chưa có bài nộp vẫn xuất hiện sau khi công bố, với tỷ lệ “Chưa có”. Đề nháp chưa có nội dung chốt có thể chưa có dòng báo cáo.
- Nội dung, điểm, đáp án hoặc rubric của dữ liệu lịch sử khác nhau được tách thành phiên bản riêng. Sửa ngân hàng hiện tại không sửa lại báo cáo bài đã nộp.

Cảnh báo ít hơn 5 bài là thông tin về cỡ mẫu, không kết luận câu hỏi tốt/xấu. Báo cáo hiện là thống kê mô tả; chưa có độ phân biệt, độ tin cậy hoặc hiệu chỉnh độ khó. Không hiển thị danh tính sinh viên hay nội dung trả lời tự luận trong báo cáo này.

## Xuất và giới hạn

**Xuất CSV đã lọc** lấy toàn bộ kết quả phù hợp, không chỉ trang đang xem; tối đa 1.000 phiên bản và 2 MiB. Nếu vượt giới hạn, lọc hẹp hơn. Tệp dùng UTF-8 BOM, thoát nội dung có thể bị bảng tính hiểu là công thức. Báo cáo được tổng hợp trong một giao dịch đọc nhất quán; tải CSV sau đó có thể phản ánh bài nộp mới hơn màn hình.

API: `GET /exams/:id/analysis` và `GET /exams/:id/analysis.csv`. Máy chủ kiểm tra quyền quản lý lớp trước khi tổng hợp. Ánh xạ phương án gốc chỉ lưu nội bộ, không gửi qua bài làm/kết quả/sổ câu sai của sinh viên.

## Kiểm tra

Chạy `npm test`, `npm run build`, `node scripts/exam-insights.integration.mjs`, `node scripts/exam-authoring.integration.mjs` và `npx playwright test tests/ui/exam-insights.spec.ts tests/ui/learning.spec.ts`. Bộ API PostgreSQL trong `scripts/integration.mjs` có luồng trộn/lưu/tiếp tục/chấm, báo cáo, phân quyền, CSV và sao chép lớp. CI chạy lại toàn bộ kiểm tra trên Linux.

Bản mã `2434a56` đã qua [CI Linux](https://github.com/thedau/smart-lms/actions/runs/45991075772): 105 unit, 108 kiểm tra mới, 12 hành trình trình duyệt, 627 kiểm tra API và 54 kiểm tra backup/restore.

Không thêm AI hoặc Docker. Không chạy triển khai AWS trong đợt này. Email thật, vận hành Linux thật, vị trí sao lưu định kỳ và nghiệm thu với giảng viên/sinh viên thật vẫn đang hoãn.
