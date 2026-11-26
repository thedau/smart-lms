# Hoàn thiện LMS — bỏ AI ngày 26/11/2026

Theo yêu cầu của chủ dự án, đã gỡ chatbot, lịch sử hội thoại khỏi giao diện/API, sinh câu hỏi/ôn tập bằng AI, gợi ý chấm tự luận, provider diagnostics và các lệnh kiểm tra/reindex model. Không cần khóa model hoặc dịch vụ AI để chạy LMS. Không triển khai AWS trong đợt này.

## Các luồng được giữ

- Quản lý lớp công khai/riêng tư, mã mời, thành viên, bài giảng và thông báo.
- Tài liệu PDF/DOCX/TXT: tải lên, trích xuất chữ, xem trước/đọc/tải theo quyền, theo dõi trạng thái và xử lý lại khi lỗi.
- Giảng viên soạn hoặc nhập JSON câu hỏi, duyệt và tạo/công bố đề. Trắc nghiệm chấm theo đáp án; tự luận giảng viên nhập điểm/nhận xét theo rubric, có lịch sử sửa và chống ghi đè.
- Bài tập/tệp nộp/lịch sử, chấm theo tiêu chí, gia hạn riêng, yêu cầu xem lại điểm, tổng kết theo trọng số.
- Việc cần làm, lịch và ICS, ghi chú riêng, sổ câu sai, tiến độ/lộ trình theo chủ đề, hỏi đáp với giảng viên và sao chép lớp.
- Bảo mật phiên theo thiết bị, giới hạn truy cập và xử lý tệp, sao lưu/khôi phục.

## Chuyển dữ liệu cũ

Dừng các API/worker cũ và sao lưu trước khi nâng phiên bản. Chạy migration theo quy trình hiện có, rồi chỉ khởi động backend mới. Migration `CoreLms1795651200000` chuyển job tài liệu sang `document_jobs`, giữ ID và kết quả đã hoàn tất; job đang chạy chuyển về chờ để xử lý lại. Job AI còn chờ/chạy được kết thúc, không thực thi nữa.

Nội dung tài liệu, câu hỏi cũ, snapshot bài thi, bài làm, điểm và lịch sử không bị xóa. Các bảng/trường AI lịch sử giữ nguyên để bảo toàn dữ liệu nhưng runtime không dùng. Cột embedding cũ chuyển thành mảng số thông thường, không còn index vector hoặc thao tác tìm kiếm vector. Database mới không cần pgvector. Bộ nạp pgvector trong runner local chỉ được giữ để mở và nâng database `.data/postgres` từ phiên bản cũ; không gọi AI. Với bản sao lưu cũ còn kiểu vector, cần extension tương ứng trong môi trường phục hồi trước khi nâng cấp.

Biến model/AI cũ trong cấu hình riêng không còn được đọc; có thể bỏ sau khi nâng cấp. Build backend dọn các module đã bị xóa khỏi `dist`, tránh đóng gói mã AI cũ. Template triển khai đã bỏ parameters/quyền gọi Bedrock; thay đổi chỉ ở mã nguồn, chưa áp dụng AWS.

## Kiểm tra

`npm run build`, `npm test`, `node scripts/core-lms.integration.mjs`, `npm run test:ui`, `npm run test:integration` (cần API thử nghiệm và dữ liệu demo riêng). Bộ kiểm thử nâng cấp dùng vector cũ để chứng minh bảo toàn dữ liệu; bộ kiểm thử database mới và CI runtime dùng PostgreSQL không có extension.

Email thật, vận hành Linux thật, sao lưu định kỳ tại nơi vận hành và nghiệm thu người dùng thật vẫn tạm hoãn theo yêu cầu trước đó. Kết quả thực chạy ghi tại [verification.md](verification.md).

Bản mã `75261b9` đã qua [CI Linux](https://github.com/thedau/smart-lms/actions/runs/45776576961): 97 unit test, 10 hành trình trình duyệt và 565 kiểm tra API, cùng kiểm tra migration và sao lưu/khôi phục. Không triển khai AWS.
