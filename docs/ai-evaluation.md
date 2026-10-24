# Đánh giá AI bằng dữ liệu thật

Không sử dụng chế độ `demo` để báo cáo độ chính xác LLM. Chạy với provider thật, cố định model và cấu hình embedding; ghi ngày, provider, model, số chiều, prompt và tập kiểm tra.

| Chức năng | Tập kiểm tra | Cách tính |
|---|---|---|
| Sinh câu hỏi | 30–50 câu từ tài liệu có quyền sử dụng | Số câu giảng viên chấp nhận / tổng số câu; ghi lỗi kiến thức, nhiều đáp án đúng, phương án yếu |
| Truy xuất RAG | 20–30 câu có đoạn nguồn chuẩn, thêm câu ngoài phạm vi | Recall@5 của đoạn đúng; tỷ lệ từ chối khi không có nguồn |
| Trả lời RAG | Cùng tập câu hỏi | Giảng viên đánh giá đúng/sai, đủ/thiếu nguồn; không chỉ dùng điểm cosine làm độ chính xác |
| Chấm tự luận | 15–20 bài và rubric đã chấm độc lập | MAE = trung bình trị tuyệt đối (điểm AI − điểm giảng viên), cùng thang điểm |

Ghi kết quả ở CSV gồm `case_id,provider,model,expected,actual,source_ids,latency_ms,reviewer_notes`. Không ghi API key, mật khẩu hoặc bài làm có dữ liệu cá nhân vào báo cáo công khai. Không thay đổi đáp án chuẩn sau khi đã thấy kết quả để tăng điểm đánh giá.

Với load test, dùng endpoint không gọi LLM và PostgreSQL server/RDS; ghi cấu hình máy, mức đồng thời, số request, tỷ lệ lỗi và p95. Kết quả PGlite local chỉ chứng minh luồng tích hợp, không thay thế thử nghiệm nhiều kết nối trên AWS.
