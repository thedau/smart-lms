# Lịch sử chat — đợt 3, ngày 03/11/2026

## Hành vi

- Trợ lý liệt kê hội thoại của chính tài khoản trong khóa học đang chọn, mới nhất trước. Có tạo hội thoại mới, tải lịch sử cũ và tải tin nhắn cũ. URL giữ course/session để tải lại hoặc mở lại đúng hội thoại.
- Lịch sử nằm trong PostgreSQL, có thể đọc từ thiết bị khác sau đăng nhập. Không lưu nội dung hội thoại trong localStorage/sessionStorage.
- Mỗi câu hỏi dùng tối đa 12 tin nhắn gần nhất, giới hạn tổng 12.000 ký tự và 4.000 ký tự mỗi tin nhắn. Truy xuất tài liệu dùng câu hỏi hiện tại cùng hai câu hỏi gần nhất của người học; câu trả lời AI cũ không được dùng làm bằng chứng.
- Trích dẫn có đoạn văn để đối chiếu và nút mở tài liệu gốc trong trình đọc hiện có. Chỉ mở document ID còn thuộc danh sách tài liệu của khóa học, API kiểm tra lại quyền truy cập.
- Đổi khóa học/hội thoại hoặc rời trang hủy việc chờ ở trình duyệt; tác vụ máy chủ có thể tiếp tục. Khi mở lại hội thoại đang chạy, giao diện kiểm tra mỗi 2,5 giây và tải câu trả lời khi xong. Trạng thái tác vụ có lease 10 phút để không khóa hội thoại vô hạn sau gián đoạn.
- Mỗi lần gửi có request ID. Thử lại cùng nội dung/course/session dùng lại ID; kết quả đã hoàn tất được trả lại mà không gọi model hoặc ghi thêm tin nhắn. Yêu cầu đang chạy trả 409. Không chạy hai câu hỏi đồng thời trong cùng hội thoại.

## Quyền và dữ liệu

Danh sách và tin nhắn đều giới hạn theo chủ hội thoại, kể cả khi người gọi là giảng viên hoặc admin. Người học phải còn quyền vào khóa học. Khi model trả về, máy chủ kiểm tra lại quyền trước khi ghi câu hỏi/câu trả lời; hủy enrollment trong lúc chờ sẽ không lưu kết quả đó. Lỗi provider trả thông báo chung, không đưa response body chứa bí mật vào lịch sử/lỗi API.

Migration `ChatHistory1793606400000` thêm cột `provider` nullable và các index cho lịch sử/tác vụ, giữ tin nhắn cũ. Các câu trả lời demo mới giữ nhãn minh họa sau khi mở lại; tin nhắn cũ chưa có provider không suy đoán nhãn. Chạy migration trước khi chạy backend mới; không reset database.

API:

- `GET /courses/:id/chat-sessions?limit=20&before=SESSION_UUID`: `{items,next_cursor}`. Tối đa 50 mục/lần.
- `GET /ai/chat-sessions/:id/messages?limit=40&before=MESSAGE_UUID&course_id=COURSE_UUID`: `{session_id,course_id,items,next_cursor,active}`. Tối đa 100 tin/lần, trả theo thứ tự thời gian. Đây là response phân trang thay cho array cũ.
- `POST /ai/chat`: giữ các trường cũ, thêm `request_id` UUID tùy chọn. Frontend mới luôn gửi ID. Client cũ không gửi ID không được bảo đảm chống trùng khi tự gửi lại.

## Kiểm tra

- `npm test`: 31 backend + 29 frontend tests; `npm run build` cho hai ứng dụng.
- `node scripts/chat-history.integration.mjs`: 11 kiểm tra SQL trên PGlite riêng, gồm quyền sở hữu/khóa học, cursor, timestamp microsecond, thứ tự user/assistant và lease tác vụ.
- `node scripts/chat-provider.integration.mjs`: backend + database + HTTP provider giả lập riêng; 22 kiểm tra ngữ cảnh, gửi trùng/đồng thời, lỗi rồi thử lại và thu hồi quyền khi model đang chạy. Dùng cổng 3001, 55434 và 7044; tự đóng khi xong. Chạy từ repo root sau build và cài dependencies ở root/backend.
- `npm run test:integration` với API demo local: 183 kiểm tra đạt trong lần kiểm tra đợt này, gồm lịch sử riêng tư, pagination, chống trùng và quyền enrollment.
- Browser QA dùng dữ liệu mẫu, provider giả lập và database trong bộ nhớ; xác nhận tạo/hỏi tiếp, F5, mở nguồn, đổi khóa học lúc chờ không lẫn câu trả lời. Viewport 390×844 không tràn ngang, ghi chú tác vụ vẫn hiển thị. Không dùng model hoặc database production để kiểm tra chất lượng AI.

Để kiểm tra giao diện với provider giả lập trong PowerShell: đặt `$env:CHAT_BROWSER_QA='true'`, chạy `node scripts/chat-provider.integration.mjs`, mở `http://127.0.0.1:5174`. Tạo `.data/chat-qa.stop` để dừng và xóa biến môi trường sau khi dùng. Ảnh kiểm tra local nằm trong `.data`, không commit.
