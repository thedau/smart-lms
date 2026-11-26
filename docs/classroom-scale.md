# Hoàn thiện mục 1–5 — 13/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## 1. Phiên đăng nhập theo thiết bị

Mỗi lần đăng nhập tạo một phiên riêng. Làm mới token giữ nguyên mã phiên và luân chuyển refresh token. Máy chủ kiểm tra trạng thái/hạn phiên trên các yêu cầu được bảo vệ; thu hồi một phiên chặn access token, refresh token và liên kết tải tài liệu cục bộ thuộc phiên đó. Các phiên khác vẫn hoạt động. Đổi/khôi phục mật khẩu và đăng xuất mọi thiết bị thu hồi tất cả phiên như trước.

Trong **Tài khoản → Thiết bị đang đăng nhập**, người dùng xem 20 phiên mỗi trang, nhận biết phiên hiện tại và xác nhận đăng xuất một phiên. Tên thiết bị chỉ được suy ra từ trình duyệt, có thể trùng hoặc bị giả mạo; đây không phải nhận diện phần cứng. Không lưu IP hoặc trả về token/hash token. Thời gian làm mới gần nhất được cập nhật khi đăng nhập/làm mới, không phải theo dõi từng lần đọc trang.

`POST /auth/logout` thu hồi phiên đang gọi, không dựa vào token của thiết bị khác. `GET /auth/sessions?page=1` và `DELETE /auth/sessions/:id` chỉ thao tác các phiên của chính người dùng. Đăng xuất được xác nhận bởi máy chủ; thiết bị mất mạng cần kết nối lại để thực hiện thu hồi phía máy chủ. Nội dung đã hiện trên màn hình không được xóa từ xa; các yêu cầu mới từ phiên đã thu hồi bị từ chối.

Các điểm cuối công khai đăng nhập/refresh/khôi phục dùng thông tin xác thực trong nội dung yêu cầu, không bị một Bearer header cũ chặn nhầm. Trình duyệt cũng không đính kèm access token vào các điểm cuối công khai này. Giới hạn IP 20/phút giữ cho các thao tác auth; GET đọc danh sách phiên chịu hạn mức API chung, không tiêu tốn giới hạn thử đăng nhập.

**Nâng cấp:** migration `ClassroomScale1794700800000` tăng phiên bản của tài khoản hiện có và thu hồi refresh token cũ. Người dùng cần đăng nhập lại một lần; các URL tải cục bộ cũ không có mã phiên mới cũng cần lấy lại. Chưa chạy migration trên máy chủ vận hành.

## 2. Kiểm tra và xử lý tệp

Giới hạn tệp đầu vào vẫn là 10 MB. DOCX được đọc bằng yauzl theo từng thành phần: tối đa 2.000 thành phần và 30 MB giải nén; đối chiếu số byte thực tế và CRC, bắt buộc có các thành phần DOCX chuẩn. Từ chối tên trùng/đường dẫn không hợp lệ, tệp mã hóa, thành phần macro, phương thức nén ngoài STORE/DEFLATE và XML không phải UTF-8 hoặc có DTD/ENTITY. UTF-16 XML hiếm gặp không nằm trong phạm vi nhận ở bản này.

Kiểm tra DOCX tối đa 5 giây. Đọc nội dung tài liệu tối đa 15 giây, 100.000 ký tự và 200 trang PDF; PDF vượt giới hạn bị từ chối, không âm thầm bỏ trang. Bộ đọc PDF đã nâng từ pdf-parse 1.1.1 lên 2.4.5, đặt `isEvalSupported=false` và tắt XFA. Bộ đọc cũ chứa PDF.js cũ; thay đổi này cũng bỏ bộ đọc nhúng cũ thay vì chỉ dựa vào kết quả audit phụ thuộc.

Tác vụ chạy trong **tiến trình Node con**, tối đa 128 MB V8 heap mỗi tiến trình; quá hạn thì dừng tiến trình. Không truyền JWT/khóa ứng dụng qua môi trường con. Giới hạn heap không phải giới hạn toàn bộ RSS của hệ điều hành, và đây không phải phần mềm chống virus hoặc một sandbox hệ điều hành. Kích thước đầu vào/giải nén, số tác vụ đồng thời và thời gian được kiểm soát thêm ở các lớp khác.

Bài tập kiểm tra tệp trước khi mở giao dịch ghi bài nộp; sau đó vẫn đối chiếu lại quyền/hạn/phiên bản để không ghi đè thay đổi từ cửa sổ khác. Tệp không hợp lệ không làm tăng phiên bản bài nộp.

## 3. Danh mục phân trang tại máy chủ

`GET /course-catalog` trả `items`, `total`, `next_cursor`, `limit`. Bộ lọc: `q` (tối đa 120 ký tự), `scope=all|mine`, `state=active|archived|all`, `sort=newest|oldest|title`, `limit` tối đa 50 (giao diện dùng 12).

Danh mục dùng cursor theo thời gian/tên và ID để có thứ tự duy nhất; không dùng OFFSET sâu. Cursor giữ độ chính xác microsecond của thời gian và gắn với người dùng/bộ lọc/sắp xếp. Cursor hỏng hoặc dùng với bộ lọc khác trả 400, không làm đổi phạm vi quyền truy cập. Mỗi trang kiểm tra lại quyền hiện tại; danh sách không đóng băng dữ liệu giữa nhiều lần bấm trang.

Tìm kiếm và đếm tổng thực hiện tại máy chủ; `%`, `_`, dấu gạch chéo ngược được coi là văn bản khi tìm. Thống kê bài/tài liệu/tiến độ chỉ tính cho trang đã chọn (thêm một lớp để biết còn trang sau). Giao diện có tìm kiếm trễ 300 ms, sắp xếp và trang trước/sau; đổi bộ lọc về trang đầu. API `GET /courses` cũ giữ tương thích cho các bộ chọn và tích hợp hiện có; danh mục giao diện đã chuyển sang API phân trang mới.

## 4. Giới hạn tác vụ nặng

- Mỗi tiến trình API nhận tối đa 2 lượt tải tệp đồng thời, chặn trước khi đọc toàn bộ multipart vào bộ nhớ.
- Mỗi tiến trình API chạy tối đa 2 tiến trình con xử lý tệp; không xếp hàng HTTP không giới hạn.
- Dùng các slot trong PostgreSQL để giới hạn **1 lượt ZIP** và **2 tác vụ tài liệu** trên các bản sao cùng dùng database. Hết slot trả 429 với `Retry-After: 5`; tác vụ tài liệu nền chờ trong hàng đợi hiện có khi chưa lấy được tài nguyên.
- Lease dài 2 phút, làm mới mỗi 20 giây, dùng mã riêng để lượt cũ không giải phóng slot của lượt mới. Khi ghi kết quả tài liệu, đối chiếu/khóa lease trong giao dịch để không ghi kết quả của lượt đã mất quyền xử lý. Lease công việc nền và cơ chế phục hồi sau 10 phút hiện có vẫn giữ riêng.
- ZIP chốt metadata của lần nộp chính thức trong giao dịch ngắn, đọc/nén ngoài giao dịch. Giữ giới hạn 100 bài/100 MB; nén trong tiến trình con tối đa 60 giây. Quyền và việc loại bản soạn chưa nộp vẫn được kiểm tra.

Các giới hạn này ưu tiên ZIP và tài liệu; không thay đổi chức năng AI hoặc giới hạn sử dụng AI. Dung lượng ghi/index tăng thêm là đánh đổi cho quản lý phiên và slot chung. Migration tạo index có thể chờ khóa khi triển khai trên dữ liệu lớn, cần chọn thời điểm bảo trì phù hợp.

## 5. Đo mô phỏng lớp học và trình duyệt

`node scripts/classroom-load.mjs` tự tạo database PGlite trong bộ nhớ, API cổng 3013 và PostgreSQL-wire cổng 55438; không kết nối database hay ứng dụng đang dùng. Fixture 20 sinh viên, một bài MCQ, hai lần lưu đáp án và tài liệu PDF khoảng 1 MB. Giữ bcrypt cost 12, giới hạn IP 20 auth/phút và 150 API/phút; khoảng chờ hạn mức được ghi riêng.

Kết quả Windows cục bộ (một kết nối database): **0 lỗi, 20/20 điểm cuối đúng**, tổng khoảng 66,2 giây, trong đó 52 giây chờ hạn mức. p95: danh mục 189 ms, tải PDF 173 ms, bắt đầu thi 321 ms, lưu đáp án 138 ms, nộp bài 280 ms. Đăng nhập 20 sinh viên đồng thời có p95 **8,58 giây**, còn là điểm cần tối ưu khi lớp cùng đăng nhập. API RSS đỉnh khoảng 148 MB, độ trễ vòng lặp sự kiện p95 lớn nhất trong các mẫu khoảng 433 ms; đây chỉ là tiến trình API, không phải tổng bộ nhớ cả hệ thống. Kịch bản này không chạy đồng thời ZIP lớn và xử lý tài liệu.

`$env:BROWSER_TRIALS='3'; node scripts/measure-browser.mjs` (PowerShell) đóng gói web thật, mở Chromium/Edge cục bộ và đo bằng web-vitals 6.2.3. Đo từ lần tải mới trang tổng quan giảng viên đã đăng nhập, kèm thao tác danh mục và hộp thoại; mỗi kiểu 3 lượt. Điện thoại giả lập 390×844, mạng 1,6 Mbps/độ trễ 80 ms và CPU chậm 4 lần.

| Kịch bản | LCP trung vị | INP trung vị | CLS trung vị |
| --- | ---: | ---: | ---: |
| Desktop localhost | 172 ms | 40 ms | 0,016 |
| Điện thoại 4G/CPU×4 | 1.720 ms | 216 ms | 0,074 |

INP điện thoại dao động 176–248 ms, trung vị còn thuộc mức cần cải thiện; không coi mọi chỉ số đều đạt. Khối công việc được tải đồng thời với dữ liệu tổng quan trước khi hiện nội dung, giảm dịch chuyển bố cục khi phản hồi đến sau. Bỏ hiệu ứng làm mờ nền hộp thoại/menu để giảm công việc vẽ. Lượt đầu trước sửa ghi CLS điện thoại 0,135; số này là một lượt lab, không phải baseline thống kê dài hạn.

Các số trên là phép đo localhost có fixture nhỏ, không chứng minh sức chứa máy chủ vận hành hay thay nghiệm thu người dùng thật. Báo cáo JSON ở `.data/classroom-load-report.json` và `.data/browser-performance-report.json`; không chứa token, mật khẩu hay dữ liệu học viên thật. CI đo lại kịch bản lớp độc lập và kiểm tra tính đúng; thời gian trên Linux có thể khác, không áp SLA thời gian của Windows vào CI.

## Kiểm chứng và tham khảo

Đã đạt cục bộ: build, 113 unit tests, 103 kiểm tra dữ liệu/tệp/phiên/cursor/slot mới, kiểm tra HTTP mới, 125 giảng dạy, 68 workflow và 48 readiness. Toàn bộ 9 hành trình giao diện trên Windows đã đạt (9,1 phút). [CI bản `6e2ca4f` đã đạt](https://github.com/thedau/smart-lms/actions/runs/43404920467): 113 unit tests, 103 kiểm tra mới, 9 hành trình Chromium/Linux (8,6 phút), 620 kiểm tra API và 53 kiểm tra sao lưu/khôi phục đủ 45 bảng/tài liệu/pgvector thật. Gói JavaScript ban đầu trên CI là 312.317 byte/96.208 byte gzip, nằm trong ngân sách 350.000/110.000 byte. Mô phỏng lớp trên Linux cũng đạt 20/20 kết quả đúng, p95 đăng nhập khoảng 4,45 giây, lưu đáp án 122 ms và nộp bài 168 ms; khác biệt với Windows cho thấy không dùng số lab làm SLA máy chủ thật. Chi tiết trong [verification.md](verification.md). Chưa triển khai lên máy chủ thật.

Nguồn thiết kế: [OWASP quản lý phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP tải tệp](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html), [yauzl](https://github.com/thejoshwolfe/yauzl), [Mozilla về isEvalSupported](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq), [pdf-parse](https://github.com/mehmet-kozan/pdf-parse), [PostgreSQL LIMIT/thứ tự](https://www.postgresql.org/docs/current/queries-limit.html), [Web Vitals](https://web.dev/articles/vitals).
