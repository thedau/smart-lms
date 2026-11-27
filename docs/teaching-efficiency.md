# Chấm tự luận và nhập tệp câu hỏi — 27/11/2026

## Rubric cho câu tự luận trong bài kiểm tra

Khi soạn/sửa câu tự luận, nhập mô tả rubric và tùy chọn thêm tối đa 10 tiêu chí, mỗi tiêu chí có tên và điểm tối đa. Rubric có thang điểm riêng: ví dụ Nội dung 6, Trình bày 4; nếu câu trong đề có 5 điểm thì tổng rubric 8/10 được quy đổi thành 4/5. Máy chủ kiểm tra đủ từng tiêu chí đúng một lần, giới hạn điểm và tính lại điểm tổng. Điểm từng tiêu chí, rubric lúc chấm và lịch sử trước/sau được lưu.

Rubric được chốt cùng nội dung đề khi công bố. Sửa ngân hàng câu hỏi không đổi rubric của đề hoặc bài làm đã chốt. Câu cũ không có rubric thành phần vẫn chấm điểm tổng như trước. Mỗi lần sửa cần lý do và đúng phiên bản, kể cả khi hai giảng viên cùng mở bài. Sinh viên chỉ thấy điểm thành phần theo thời điểm công bố kết quả.

Mở Chấm / sửa điểm để đọc câu hỏi và bài làm ngay trong form. Nháp điểm/nhận xét giữ riêng trong tab và tài khoản, tối đa 24 giờ; nút Đóng cho phép giữ nháp hoặc bỏ thay đổi. Nháp không cập nhật điểm máy chủ. Nếu điểm gốc hoặc phiên bản đã thay đổi, bản nháp cũ không được tự áp vào bản mới. Đăng xuất xóa nháp.

Xác nhận điểm chỉ lưu câu hiện tại. Lưu và chấm tiếp lưu thành công rồi mở câu tự luận còn chờ trong cùng bài; khi đã hết, mở một bài nộp đang chờ khác của cùng đề. Không có bài tiếp theo thì thông báo đã hoàn tất hàng đợi hiện tại. Nếu người khác chấm bài đó trước, máy chủ vẫn kiểm tra phiên bản khi lưu. Tải bài tiếp theo thất bại không làm mất điểm đã lưu. Rời trang trong lúc chờ sẽ ngăn phản hồi muộn tự điều hướng về bài chấm, kể cả khi mở lại cùng bài.

Khi chấp nhận yêu cầu xem lại điểm bằng một điểm tổng nhập trực tiếp, điểm thành phần cũ được giữ trong lịch sử và xóa khỏi phân rã hiện tại để tránh hiển thị tổng không khớp. Muốn lập phân rã mới, chấm lại đủ tiêu chí qua form rubric; lịch sử vẫn giữ cả hai lần.

## Nhập JSON, CSV và Excel

Ngân hàng câu hỏi → Nhập tệp. Có các mẫu JSON, CSV và Excel .xlsx. JSON giữ định dạng đã có. CSV dùng UTF-8 (có thể có BOM), dấu phẩy hoặc dấu chấm phẩy, hỗ trợ dấu nháy và xuống dòng trong ô. Excel chỉ đọc trang tính đầu tiên; không dùng công thức, ô gộp, macro hoặc liên kết ngoài. Không hỗ trợ Excel .xls cũ.

Tên cột: `type`, `topic`, `content`, `option_A`, `option_B`, `option_C`, `option_D`, `correct_answer`, `rubric`, `explanation`; tùy chọn `rubric_criteria` chứa mảng JSON tiêu chí. `type` là `mcq` hoặc `essay`. Trắc nghiệm cần đủ bốn phương án và đáp án A–D; tự luận cần mô tả rubric. Có thể sửa/thêm tiêu chí trong giao diện sau khi nhập.

Tối đa 100 câu/tệp; JSON 200 KiB, CSV/Excel 256 KiB, nội dung chuẩn hóa vẫn tối đa 200 KiB. Excel giải nén tối đa 2 MiB/100 thành phần, vùng dữ liệu tối đa 1.001 dòng và 32 cột (kể cả vùng định dạng/tham chiếu); quá giới hạn, CRC hỏng hoặc XML không hợp lệ bị chặn trước khi đọc. Xử lý chạy trong tiến trình con, bộ nhớ 128 MiB và hạn 15 giây, dùng slot tài liệu chung và giới hạn upload hiện có. Không thêm thư viện Excel vào gói JavaScript của trình duyệt.

Xem trước báo lỗi theo dòng; một câu lỗi chặn cả tệp. Tệp hợp lệ vẫn chưa lưu cho đến khi người dùng xác nhận. Nội dung trùng trong tệp được cảnh báo; với Excel/CSV, xem trước cũng cảnh báo nội dung đã có trong lớp. Không tự sửa/gộp/xóa. Xác nhận có thể tạo các câu riêng. Mã lần nhập và giao dịch được giữ như quy trình JSON: gửi lại cùng mã/nội dung không tạo trùng; tất cả câu mới ở trạng thái chờ duyệt. Xuất JSON giữ rubric thành phần; bản cũ không có tiêu chí giữ nguyên cách chuẩn hóa và digest lần nhập.

## Kiểm tra

`npm run build`, `npm test`, `node scripts/teaching-efficiency.integration.mjs`, `npm run test:ui`. Bộ mới kiểm tra rubric chốt, quy đổi điểm, chống ghi đè, quyền truy cập, công bố kết quả, phúc khảo, hàng đợi chấm, nháp, CSV nhiều dòng, Excel mẫu/công thức, giới hạn giải nén và receipt nhập.

Đợt này hoàn thiện mục chấm tự luận và nhập câu hỏi. Trộn đề, phân tích từng câu và tối ưu phản hồi điện thoại nằm ở các đợt sau. Không dùng AI, không dùng Docker và chưa triển khai AWS.

Bản mã `560f018` đã qua [CI Linux](https://github.com/thedau/smart-lms/actions/runs/45977248819): 100 unit, 11 hành trình UI, 49 kiểm tra chức năng mới, 566 kiểm tra API PostgreSQL và kiểm tra sao lưu/khôi phục. Xem [kết quả chi tiết](verification.md).
