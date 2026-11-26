# Theo dõi tiến độ học tập của lớp — đợt 9, ngày 05/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Bảng tiến độ

Chủ lớp/admin mở tab “Tiến độ học tập”. Bảng liệt kê thành viên **đang đăng ký** trong lớp, gồm tên/email, số bài giảng đã đánh dấu, tỷ lệ hoàn thành, bài kiểm tra đã nộp, bài chờ chấm, bài đang làm/chờ xác nhận hết giờ, điểm trung bình chính thức và lần đánh dấu bài giảng gần nhất.

Có tìm tên/email, lọc tiến độ bài giảng và sắp xếp theo tên hoặc số bài hoàn thành tăng/giảm. Danh sách 25 người/trang; cùng tên/số bài dùng ID để giữ thứ tự ổn định. Bộ lọc và trang nằm trong URL, giữ qua F5 và Back/Forward. Tìm `%`, `_` và `\` như ký tự thường.

Tổng quan phía trên luôn tính cả danh sách thành viên hiện tại, độc lập bộ lọc: số thành viên, số bài giảng hiện còn, số người đã đánh dấu đủ bài và tiến độ bài giảng trung bình. Chưa có bài giảng hoặc chưa có thành viên thì tỷ lệ trung bình là chưa có dữ liệu, không tự coi mọi người hoàn thành 100%.

Trạng thái bài giảng gồm: chưa đánh dấu bài nào; đang hoàn thành bài giảng; đã hoàn thành bài giảng; lớp chưa có bài giảng. Đây là tiến độ từ thao tác tự đánh dấu của người học, **không đo thời gian đọc, đăng nhập gần nhất hay mức độ hiểu bài**, không tự kết luận hoàn thành khóa học hoặc cấp chứng nhận.

## Cách tính bài kiểm tra và điểm

Mẫu số bài kiểm tra chỉ tính đề đã đến giờ mở theo máy chủ, gồm cả đề đã đóng; chưa tính đề mở trong tương lai. “Bài đã nộp” gồm đang chờ chấm và đã chấm xong. Bài còn trạng thái đang làm không tính là đã nộp, kể cả hết giờ nhưng chưa được luồng kết quả xác nhận hoàn tất.

Điểm trung bình là trung bình phần trăm của **từng bài đã chấm xong**, tính từ total_score/max_score của bài làm. Không cộng điểm thô của các đề có thang điểm khác nhau; không coi chưa làm/chưa chấm là điểm 0 và không dùng điểm gợi ý chưa được xác nhận. Không có bài đã chấm thì hiển thị “—”. Giá trị hiển thị và CSV giữ tối đa hai chữ số thập phân.

Mở hoặc xuất báo cáo không bắt đầu, nộp hay chấm bài. Các bài quá hạn được xác nhận qua luồng kết quả/bảng điểm hiện có. Số liệu cập nhật khi mở tab, đổi bộ lọc/trang hoặc bấm “Làm mới”; không phải cập nhật trực tiếp theo từng thao tác của sinh viên.

## Chi tiết từng sinh viên

Bấm “Xem bài giảng” để mở danh sách bài giảng hiện có của người đó. Có trạng thái, thời điểm đánh dấu, bộ lọc đã/chưa hoàn thành, 25 mục/trang và nút mở đúng bài giảng trong lớp. Chọn sinh viên/bộ lọc/trang chi tiết cũng nằm trong URL để tải lại giữ đúng màn hình.

Xóa bài giảng cập nhật lại mẫu số và số hoàn thành; không tính nguồn đã xóa. Sinh viên rời lớp hoặc bị gỡ không còn trong báo cáo/chi tiết; bài làm và điểm cũ vẫn xem được qua bảng điểm theo bài kiểm tra. Đăng ký lại giữ dấu hoàn thành cũ của bài hiện còn. Bảng tiến độ không hiển thị ghi chú riêng, lịch sử chat, đáp án, mật khẩu hay dữ liệu lớp khác.

## Xuất CSV và quyền truy cập

“Xuất CSV đã lọc” lấy **toàn bộ kết quả lọc**, bỏ qua trang đang mở, tối đa 5.000 thành viên. Vượt giới hạn yêu cầu tìm/lọc hẹp hơn, không xuất thiếu dòng. Tệp có UTF-8 BOM, quote/escape dấu phẩy/dấu nháy và chặn công thức từ tên/email. Các giá trị chưa có dữ liệu để trống; thời điểm đánh dấu dùng ISO UTC đầy đủ trong CSV. Thay bộ lọc hoặc rời tab hủy lần tải đang chờ.

Chỉ giảng viên hiện sở hữu lớp và admin được đọc danh sách, chi tiết hoặc tải CSV. Sinh viên không được đọc báo cáo lớp, kể cả chi tiết của chính mình qua API này; họ tiếp tục xem tiến độ của mình trên thẻ khóa học và trong bài giảng. Giảng viên khác không có quyền đọc dù biết course/student ID. Chi tiết chỉ nhận thành viên hiện tại của đúng lớp.

API danh sách/chi tiết/xuất dùng transaction REPEATABLE READ để các số liệu của một phản hồi cùng ảnh dữ liệu. Phản hồi CSV là attachment, private/no-store. Không thêm quyền mới cho thành viên hoặc gửi dữ liệu cho dịch vụ bên ngoài.

## API và phát hành

- `GET /api/v1/courses/:id/progress?q=&stage=all&sort=least&page=1&limit=25`: trả items, total kết quả lọc, summary toàn lớp, as_of và thông tin trang. stage: all/not_started/learning/complete/no_lessons; sort: name/least/most; limit tối đa 100, q tối đa 120 ký tự.
- `GET /api/v1/courses/:id/progress.csv`: cùng bộ lọc, bỏ qua page/limit khi lấy dữ liệu xuất. Hơn 5.000 kết quả trả 409.
- `GET /api/v1/courses/:id/progress/:student?status=all&page=1&limit=25`: status all/completed/incomplete; limit tối đa 100. Thành viên không thuộc lớp trả 404 sau khi xác nhận quyền quản lý lớp.

Đợt này chỉ đọc các bảng hiện có, không thêm schema hoặc migration. Các migration từ đợt trước vẫn phải đầy đủ. Cập nhật backend trước hoặc cùng frontend để có API mới. Giữ nguyên phần AI, không gọi model thật hoặc thực thi triển khai AWS.

## Kiểm tra

- Build backend TypeScript và frontend TypeScript/Vite đạt. `npm test`: 46 backend + 53 frontend tests đạt, gồm giới hạn/bộ lọc, CSV chống công thức, số thập phân/null và URL giữ riêng bộ lọc/trang chi tiết.
- `node scripts/course-progress.integration.mjs`: 14 kiểm tra trên PGlite riêng, bao gồm roster hiện tại, dấu bài của lớp khác không bị cộng, bài thi chưa mở bị loại, điểm chờ chấm không vào trung bình, dữ liệu rỗng, xóa nguồn, lọc ký tự thường, phân trang, chi tiết và CSV. Đọc báo cáo không tự nộp bài.
- `npm run test:integration`: 465 kiểm tra API + database tổng thể đạt. Các trường hợp mới kiểm tra quyền sinh viên/giảng viên khác/admin, input sai, dấu hoàn thành lên bảng/chi tiết, thành viên sai lớp, xuất đủ dữ liệu từ trang không có dòng, rời/đăng ký lại giữ dấu và xóa bài giảng cập nhật tổng.
- Browser QA lớp mẫu 28 thành viên/3 bài: phân trang 25+3, tiến độ 33,33%/66,67%/100%, điểm chính thức 87,5%/90%/72,5%, bài chờ chấm vẫn chưa có điểm trung bình. CSV từ trang 2 có đủ 28 dòng; kiểm tra bằng trình đọc CSV. F5/Back giữ bộ lọc và chi tiết, lọc hai bài chưa hoàn thành và mở đúng bài. Viewport 390×844 không tràn ngang cả trang; vùng bảng cuộn ngang riêng. Đã sửa nhãn tiến độ để nằm riêng dòng, không đè số liệu kế bên.
- Ảnh local `.data/ux-course-progress.png`, `.data/ux-progress-detail.png`, `.data/ux-progress-mobile.png`, CSV `.data/progress-browser-export.csv` không commit. Chỉ dùng dữ liệu mẫu local; chưa phát hành production hoặc kiểm thử tải nhiều người đồng thời.
