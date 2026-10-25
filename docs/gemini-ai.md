# Kết nối AI thật với Gemini

Đối chiếu tài liệu Google ngày 25/10/2026. Dự án đã có provider Gemini trực tiếp cho tạo câu trả lời, câu hỏi, gợi ý chấm tự luận và embedding. Các cấu hình HTTP/Bedrock hiện có tiếp tục hoạt động.

## 1. Tạo API key

Vào [Google AI Studio](https://aistudio.google.com/apikey), chọn/tạo project rồi tạo API key. Chọn gói Free nếu project và khu vực đủ điều kiện; quota phụ thuộc tài khoản/model. Không cần bật billing trả phí để thử một model có Free tier. Tham khảo [API keys](https://ai.google.dev/gemini-api/docs/api-key), [pricing](https://ai.google.dev/gemini-api/docs/pricing) và [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).

Free tier có giới hạn và Google có thể sử dụng nội dung gửi lên để cải thiện sản phẩm. Chọn chính sách phù hợp trước khi đưa tài liệu hoặc bài làm không công khai vào dịch vụ.

## 2. Cấu hình Render

Trong service `smart-lms-api` → Environment, thêm/sửa:

```dotenv
LLM_PROVIDER=gemini
LLM_MODEL=gemini-3.1-flash-lite
EMBEDDING_PROVIDER=gemini
EMBEDDING_MODEL_ID=gemini-embedding-2
EMBEDDING_DIMENSIONS=1024
GEMINI_API_KEY=YOUR_GOOGLE_AI_STUDIO_API_KEY
AI_DAILY_LIMIT_PER_USER=30
```

Thay key bằng giá trị riêng của bạn và lưu/deploy lại backend. Giữ nguyên Neon, Supabase Storage, CORS, JWT và các biến khác. Không đặt key trong Cloudflare, `VITE_*`, Git hoặc chat. Các model trên được tài liệu Google liệt kê có Free tier tại thời điểm kiểm tra; phải kiểm tra quota và quyền truy cập trên project thực tế của bạn.

Gemini Flash-Lite sinh nội dung; Gemini Embedding 2 biến văn bản thành vector phục vụ tìm kiếm ngữ nghĩa. Giữ 1024 chiều để khớp schema hiện tại. Adapter gọi API Gemini trực tiếp, yêu cầu đúng số chiều, chuẩn hóa vector và dùng JSON mode cho tạo câu hỏi/chấm điểm. Xem [embeddings](https://ai.google.dev/gemini-api/docs/embeddings).

## 3. Kiểm tra

Admin có thể mở Tài khoản của tôi → Kết nối Gemini → Kiểm tra model Gemini để đọc model API key thực sự hỗ trợ. Danh sách được gọi trên backend, không lộ key. Nếu model cấu hình không được liệt kê, kiểm tra lại model ID trong Render; không tự đổi sang model khác khi đã có vector chưa tạo lại chỉ mục. Danh sách model chỉ chứng minh khả năng truy cập metadata, không bảo đảm quota hoặc chất lượng sinh nội dung.

Sau khi sửa lỗi cấu hình/quota, giảng viên hoặc admin chọn Xử lý lại ở tài liệu thất bại. Tác vụ dùng file đã lưu, không cần upload bản trùng và vẫn được tính vào giới hạn AI hằng ngày.

- Mở `https://smart-lms-api-fz1l.onrender.com/api/v1/health`; cả `llm_provider` và `embedding_provider` phải là `gemini`. Health chỉ cho biết cấu hình và database, không chứng minh key có quota/quyền gọi model.
- Với môi trường backend đã điền đủ biến riêng, chạy `npm run build` rồi `npm run ai:check`. Lệnh gọi một embedding và một lần sinh JSON bằng văn bản thử, sử dụng quota của project. Không in key hoặc vector.
- Thử một tài liệu mới: upload → chờ ready → hỏi theo tài liệu, kiểm tra nguồn → tạo câu nháp → giảng viên duyệt → thử gợi ý chấm tự luận.
- HTTP 401/403: kiểm tra key, quyền API/project và khu vực. HTTP 404: kiểm tra model ID/quyền truy cập. HTTP 429: kiểm tra quota, giảm số yêu cầu hoặc chờ hồi quota; không tự bật trả phí.

Chưa có API key của chủ dự án nên chưa xác minh lời gọi Gemini thật. Unit test dùng HTTP giả lập; không coi test này hoặc health là bằng chứng đã kích hoạt AI thật.

## Tài liệu đã upload từ trước

### Render dừng với lỗi embedding configuration mismatch

Các bản cũ lưu cả `EMBEDDING_MODEL_ID` vào danh tính demo, dù thuật toán demo luôn dùng hash-v1. Bản sửa chuẩn hóa các danh tính `demo:*` về `demo:hash-v1` khi số chiều giữ nguyên, không sửa vector hoặc xóa tài liệu. Để khôi phục backend, đặt `EMBEDDING_PROVIDER=demo`, `EMBEDDING_MODEL_ID=hash-v1`, `EMBEDDING_DIMENSIONS=1024`, rồi deploy commit mới; phần LLM vẫn có thể dùng Gemini.

Nếu chưa có vector và không có tác vụ pending/running, backend cho phép đổi provider/model với cùng số chiều trong một transaction khóa các bảng liên quan. Không cần reindex chỉ mục rỗng. Nếu đã có vector hoặc công việc đang xử lý, backend vẫn chặn chuyển model và log rõ danh tính/số chiều đã lưu, cấu hình yêu cầu, số chunks và active_jobs. Không in khóa API hoặc chuỗi kết nối. Không sửa `app_settings` thủ công để bỏ qua kiểm tra: vector cũ cần được tạo lại trước khi đổi không gian embedding.

Embedding theo quy tắc và embedding Gemini thuộc hai không gian khác nhau, dù cùng 1024 chiều. Phải tạo lại chỉ mục cho tài liệu cũ trước khi dùng tìm kiếm Gemini trên chúng. Không chỉ đổi provider rồi tiếp tục so sánh các vector cũ với truy vấn mới. Giữ file gốc và lịch sử khóa học; không xóa database để chuyển model. Với project chưa có tài liệu, có thể bật cả hai provider ngay rồi upload tài liệu mới.

Nếu đã có nhiều tài liệu, bật LLM Gemini trước và tạm giữ `EMBEDDING_PROVIDER=demo` trong lúc chuẩn bị chuyển chỉ mục; câu trả lời/tạo câu hỏi/chấm vẫn dùng Gemini, nhưng truy xuất tài liệu chưa dùng embedding ngữ nghĩa thật. Đây là giai đoạn chuyển đổi, không phải cấu hình đầy đủ. Sau khi chuyển chỉ mục, bật embedding Gemini và kiểm tra lại.
