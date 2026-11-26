# Sáu luồng giảng dạy và học tập

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

Các chức năng dưới đây nằm trong từng lớp học. Thông báo tập trung nằm ở biểu tượng chuông và mục **Thông báo** của menu chính.

## Công bố đáp án và điểm

Khi tạo đề, giảng viên chọn **Công bố đáp án và điểm**: ngay sau nộp, sau khi đóng đề hoặc công bố thủ công. Đề mới mặc định công bố sau khi đóng. Đề đã tồn tại trước bản nâng cấp giữ cách xem ngay như trước.

Trong tab **Bài kiểm tra**, mở **Cài đặt công bố kết quả** để thay đổi cách công bố. Với chế độ thủ công, đánh dấu **Công bố ngay** rồi lưu. Giảng viên vẫn xem và chấm bài trước thời điểm công bố; sinh viên chỉ thấy bài trả lời của mình và trạng thái chờ công bố. Đáp án, rubric, nhận xét, điểm, sổ câu sai và điểm tổng kết đều tuân theo lựa chọn này. Các kết quả đã được xem hoặc sao chép trước khi đổi chính sách không thể thu hồi.

## Bài tập nộp tệp

Giảng viên mở **Bài tập → Giao bài tập**, đặt yêu cầu, điểm tối đa, hạn đúng giờ và hạn cuối nhận bài. Hai hạn bằng nhau nghĩa là không có khoảng nhận bài muộn. Để nháp khi đang soạn; chọn công bố để sinh viên nhận thông báo.

Sinh viên mở bài tập, lưu nội dung và/hoặc tải tệp rồi bấm **Nộp bài tập** và xác nhận. Lưu nháp hoặc tải tệp chưa phải nộp bài. Mỗi bài có tối đa năm tệp PDF, DOCX hoặc TXT, tối đa 10 MB mỗi tệp; không nhận ZIP hoặc mã thực thi. Tệp được kiểm tra định dạng cơ bản và chỉ tải qua phiên đăng nhập có quyền. Chưa có dịch vụ quét mã độc chuyên dụng.

Nếu được phép, sinh viên sửa và nộp lại trước hạn cuối khi bài chưa chấm. Lần nộp trước vẫn có hiệu lực, kể cả khi bản soạn lại chưa được nộp trước hạn cuối. Giảng viên chỉ đọc và chấm lần nộp đã chốt trước đó; văn bản và tệp mới chưa nộp vẫn riêng tư. Mỗi lần nộp giữ nguyên văn bản, danh sách tệp, thời điểm và nhãn nộp muộn. Gỡ tệp khỏi nháp không xóa tệp của lần nộp trước. Nếu giảng viên chấm trước khi sinh viên nộp lại, bản đang soạn vẫn được giữ riêng trong phần “Bản soạn chưa nộp trước khi chấm” và không tính vào điểm. Bài đã chấm được khóa; dùng yêu cầu xem lại điểm để đối chiếu.

Giảng viên mở **Xem bài nộp → Chấm / sửa điểm bài tập**, nhập điểm, phản hồi và lý do. Lịch sử lưu người chấm, điểm/nhận xét trước và sau. Nếu bài nộp hoặc điểm đã thay đổi ở cửa sổ khác, máy chủ yêu cầu tải lại. Lớp đã có bài thi hoặc bài tập được nộp không được xóa; dùng lưu trữ để giữ lịch sử. Sau khi có lần nộp, không đổi đề bài hoặc điểm tối đa; vẫn có thể gia hạn, đổi cách nộp lại hoặc lưu trữ.

## Thông báo tập trung

Chuông cập nhật số chưa đọc khi cửa sổ đang hoạt động, khoảng 30 giây một lần. Trang thông báo có bộ lọc chưa đọc, làm mới, phân trang, mở nội dung và đánh dấu tất cả đã đọc. Thông báo gồm bài giảng/tài liệu mới, thông báo lớp, đề/bài tập công bố, cập nhật điểm, trao đổi và phản hồi yêu cầu xem lại điểm.

Thông báo thuộc tài khoản và quyền lớp hiện tại. Không xem hoặc đánh dấu thông báo của tài khoản khác; rời lớp sẽ ẩn các thông báo lớp đó. Đây là thông báo trong web; không cần SMTP và không gửi email thật. Dữ liệu thông báo bắt đầu được tạo từ bản nâng cấp, không phát lại toàn bộ sự kiện cũ.

## Điểm tổng kết theo trọng số

Giảng viên mở **Điểm tổng kết → Cấu hình trọng số**, chọn tối đa 50 bài kiểm tra/bài tập đã công bố trong lớp, đặt trọng số và ngưỡng đạt. Tổng phải bằng 100%; mỗi trọng số tối đa hai chữ số thập phân. Thay đổi cách tính áp dụng cho cả lớp và tạo thông báo.

Mỗi điểm thành phần được quy về thang 100. Ví dụ: bài thi 8/10 chiếm 40%, bài tập 9/10 chiếm 60% thì tổng kết là `80 × 40% + 90 × 60% = 86/100`. Bài chưa nộp, chưa chấm hoặc chưa công bố hiển thị trạng thái tương ứng; không tự chuyển thành 0 và không tự chia lại trọng số. Chỉ có điểm tổng kết/đạt khi đủ tất cả thành phần. Điểm tích lũy hiển thị riêng để theo dõi tiến độ.

Sinh viên chỉ thấy dòng của mình. Giảng viên lọc theo tên/email và xuất CSV, tối đa 2.000 sinh viên mỗi lần. CSV bảo vệ ô tên/email khỏi thực thi công thức khi mở bằng bảng tính. Nguồn điểm thay đổi sau phúc khảo sẽ được tính lại khi mở trang.

## Hỏi đáp theo bài giảng

Trong **Bài giảng**, chọn **Hỏi đáp về bài này**, hoặc vào **Hỏi đáp bài giảng → Đặt câu hỏi**. Chọn bài nguồn, đặt tiêu đề và mô tả. Thành viên lớp có thể phản hồi; tác giả có thể sửa câu hỏi và đánh dấu đã giải đáp/mở lại. Giảng viên có thể ghim, khóa, lưu trữ/khôi phục và ẩn phản hồi.

Danh sách hỗ trợ tìm kiếm, lọc bài nguồn/trạng thái và phân trang. Chỉ giảng viên xem danh sách lưu trữ; tác giả vẫn xem được câu hỏi của mình đã lưu trữ. Khóa/lưu trữ ngừng phản hồi mới. Bài giảng bị xóa không làm mất câu hỏi: nhãn bài nguồn đã được lưu lại. Trao đổi dùng chung trong lớp; không đăng mật khẩu hoặc thông tin riêng tư.

## Yêu cầu xem lại điểm

Sinh viên chọn **Yêu cầu xem lại điểm** ở câu trả lời đã có điểm hoặc bài tập đã chấm. Có thể gửi một yêu cầu cho mỗi lần chấm trong bảy ngày từ khi kết quả được chấm và được công bố. Bài chưa công bố không cung cấp điểm qua bước kiểm tra điều kiện.

Giảng viên mở tab **Xem lại điểm**, đối chiếu bài gốc, điểm lúc gửi và điểm hiện tại; phản hồi giữ điểm hoặc chấp nhận kèm điểm mới và lý do. Hệ thống kiểm tra phiên bản điểm và trạng thái yêu cầu để tránh xử lý hai lần. Điểm được chấp nhận cập nhật bài làm, lịch sử chấm và điểm tổng kết; sinh viên nhận thông báo. Với câu trắc nghiệm, đây là điều chỉnh có lý do sau đối chiếu, không thay đổi đáp án gốc của đề.

## Kiểm tra và vận hành

Chạy bản dựng trước khi chạy các kiểm tra tích hợp: `npm run build`, `npm test`, `npm run test:teaching`, `npm run test:readiness`. Bộ API đầy đủ có kiểm tra gửi đồng thời trên PostgreSQL; `npm run test:ui` kiểm tra các thao tác trên giao diện. Kiểm tra giao diện dùng môi trường dữ liệu riêng, không ghi vào dữ liệu học tập local đang sử dụng.

Sao lưu cần gồm database và toàn bộ thư mục uploads, bao gồm tệp của các lần nộp cũ. Diễn tập khôi phục kiểm tra cả 42 bảng và byte tài liệu/bài nộp. Tại máy Windows, diễn tập PostgreSQL dùng dữ liệu vector dạng mảng do chưa cài pgvector; CI kiểm tra pgvector thật. Email thật, kiểm tra máy chủ vận hành và nơi lưu sao lưu định kỳ vẫn tạm hoãn theo yêu cầu. Không triển khai AWS trong đợt này.

Các công cụ bổ sung (lịch chung, tiêu chí chấm, gia hạn, ZIP và sao chép lớp): [course-workflows.md](course-workflows.md).
