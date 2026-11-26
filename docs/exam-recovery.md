# Lưu bài thi và thời gian máy chủ — đợt 4, ngày 03/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Hành vi

- Hiển thị rõ đáp án đang chờ lưu, đang lưu, đã được máy chủ xác nhận, lỗi chưa xác nhận hoặc xung đột. Thời điểm lưu lấy từ máy chủ; số câu đã trả lời không được coi là bằng chứng đã lưu.
- Tự lưu sau 500 ms. Mỗi trang chỉ có một request lưu đang chạy; sửa tiếp khi đang lưu được giữ trong bộ nhớ và lưu ở phiên bản tiếp theo. Khi tab chuyển sang nền, thử lưu nốt thay đổi trước khi bộ đếm trình duyệt bị hạn chế. Câu tự luận giới hạn 20.000 ký tự như API.
- Mỗi thao tác lưu/nộp gửi `expected_version`. Máy chủ khóa hàng, kiểm tra phiên bản rồi ghi. Hai tab hoặc request đến muộn không âm thầm ghi đè bản mới; phiên bản sai trả 409. Khi nhận lỗi, nút kiểm tra đọc lại máy chủ trước khi thử lưu.
- Nếu phản hồi bị mất sau khi ghi thành công, trang đối chiếu phiên bản/nội dung đã gửi với bản máy chủ để khôi phục xác nhận. Nếu bản máy chủ khác, giữ nội dung trên trang và yêu cầu chọn “Dùng bản máy chủ” hoặc “Lưu bản trên trang này”. Lựa chọn lưu bản trên trang vẫn phải qua kiểm tra phiên bản mới.
- Đồng hồ dùng chênh lệch `deadline_at`/`server_now`, ước lượng nửa thời gian request và đếm bằng `performance.now()`. Không dùng giờ máy cá nhân để quyết định hạn thi. Đồng bộ lại khi quay về tab, có mạng lại, mỗi 60 giây hoặc phát hiện đồng hồ hệ thống nhảy; người học cũng có thể bấm đồng bộ.
- Khi về 0, trang khóa sửa và đọc trạng thái máy chủ. Máy chủ quyết định đã hết hạn hay chưa. Khi mất mạng, trang thông báo chưa xác nhận kết quả; không tự coi nộp thành công hoặc gửi đáp án sửa sau hạn để thay bản đã lưu.
- Nộp thủ công chờ request lưu đang chạy, kiểm tra bản máy chủ rồi gửi toàn bộ đáp án hiện tại kèm phiên bản. Nếu đã hết hạn, máy chủ chỉ chấm bản nháp được lưu trước hạn. Gửi lại một bài đã hoàn tất trả kết quả cũ, không chấm lại.

## Khôi phục và giới hạn

Bản chưa xác nhận được giữ trong sessionStorage của tab, riêng theo tài khoản/submission, kèm phiên bản gốc. Khi mở lại bài, chỉ áp lên bản máy chủ cùng phiên bản; khác phiên bản phải chọn bản cần dùng. Không tự áp cache cũ `lms_answers_*` chưa có phiên bản lên dữ liệu mới. Cache được xóa khi đã lưu, hoàn tất bài hoặc đăng xuất/hết phiên. Storage bị chặn/hết quota có thông báo và không ngăn tiếp tục làm bài trong bộ nhớ.

Không bảo đảm giữ được đáp án chưa lưu nếu đóng tab, xóa dữ liệu trình duyệt hoặc storage bị chặn. Sau hạn, chỉ bản máy chủ đã nhận mới được chấm. Cảnh báo rời trang chỉ hiện khi còn thay đổi chưa xác nhận hoặc đang nộp.

## Cập nhật

Migration `ExamDraftVersion1793664000000` thêm `draft_version` mặc định 0 và `draft_saved_at`, giữ bài/đáp án cũ. Chạy migration trước backend mới, sau đó cập nhật frontend cùng đợt. Frontend cũ không gửi phiên bản sẽ bị từ chối lưu/nộp trước hạn với thông báo tải lại; không chấp nhận ghi thiếu phiên bản để giữ cơ chế chống ghi đè.

`GET /submissions/:id` và start trả thêm metadata phiên bản/thời gian. `PATCH /submissions/:id/answers` trả `{saved,draft_version,draft_saved_at,server_now,deadline_at}`. Hạn được đọc bằng timestamp mới sau khi lấy row lock, tránh dùng thời gian cũ của request đã chờ khóa.

Không thay đổi phần AI hoặc triển khai AWS trong đợt này.

## Kiểm tra

- `npm test`: 33 backend + 39 frontend tests đạt, gồm save tuần tự khi còn sửa, mất xác nhận, xung đột, nháp cũ, phản hồi muộn, cache/cách ly và đồng hồ monotonic.
- Backend TypeScript và frontend TypeScript/Vite build đạt.
- `node scripts/exam-draft.integration.mjs`: 8 kiểm tra SQL trên database PGlite riêng; quyền sở hữu, snapshot câu hỏi, thiếu/sai phiên bản, lưu thành công và từ chối sau hạn/đã nộp.
- `npm run test:integration`: 188 kiểm tra đạt trên PGlite/pgvector tạm, gồm hai request cùng phiên bản chỉ một được ghi, request cũ không ghi đè, submit sai phiên bản bị chặn và nộp muộn chấm bản đã lưu. Suite chủ động chờ sau 100 request để giữ giới hạn API 150 request/phút, không tự gửi lại mutation sau 429.
- Browser QA với tài khoản mẫu và HTTP proxy local: sửa A sang B khi lần lưu A chậm 2 giây; tải lại vẫn còn B; mất response sau commit được đối chiếu lại; lỗi mất kết nối giữ đáp án; hai tab giải quyết xung đột bằng cả hai lựa chọn; nộp câu tự luận vừa sửa.
- Bài thi thử hết hạn trong lúc mất mạng: A đã lưu, B chỉ ở trình duyệt; khi mạng trở lại, kết quả dùng A và đạt 10/10. Trang không báo nộp thành công khi chưa có xác nhận. Ảnh local `.data/ux-exam-conflict.png`, `.data/ux-exam-expiry-result.png` không commit.

Các kiểm tra dùng dữ liệu local riêng, không phải kiểm thử tải nhiều thiết bị hoặc database production.
