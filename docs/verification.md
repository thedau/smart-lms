# Mục 1–5: phiên, tệp, phân trang và đo tải — 13/11/2026

## Lần cấp phát AWS Free và chuẩn bị khôi phục — 29/11/2026

- Lần thứ hai, change set `free-bootstrap-20261129-210203`: đã xác nhận trực tiếp RDS `available`, private, mã hóa, backup 1 ngày. CloudFront Distribution sau đó `CREATE_FAILED` (403) vì AWS yêu cầu xác minh project qua Support. Root stack đang rollback; Database `DELETE_FAILED` do deletion protection. Chưa tắt bảo vệ/xóa database, chưa gửi Support case và chưa triển khai được website. Đây là trạng thái mới hơn các ghi nhận chuẩn bị dưới đây.
- Profile smart-lms xác nhận FREE/ACTIVE tại Sydney. Người thực hiện Execute change set `prepare-20261129-152106`; CloudFormation đã `ROLLBACK_COMPLETE`. Sự kiện lỗi của Database chỉ ra retention 7 ngày vượt giới hạn Free, không phải lỗi runtime ứng dụng. Website chưa được triển khai thành công.
- Kiểm tra chỉ đọc sau rollback: RDS/EIP và mạng của lần thử đã bị xóa; hai bucket frontend/tài liệu và log group backend được giữ lại. Hai bucket chưa có object versions/delete markers; log group chưa có stream. Chưa tự xóa tài nguyên giữ lại hoặc thử Execute lần nữa.
- Template đã thêm RdsBackupRetentionDays, mặc định 7 và không cho tắt backup về 0. Bootstrap đề xuất 1 ngày cho Free, 7 ngày cho Paid; release kiểm tra giá trị thật khớp cấu hình. Một ngày là yêu cầu chuẩn bị thử lại, chưa được xác nhận cấp phát trên Free. Không coi preflight hoặc validate-template là phép kiểm tra toàn bộ giới hạn gói.
- Kiểm tra cục bộ sau sửa: 13 kiểm tra công cụ đạt; cfn-lint/schema Sydney không lỗi/cảnh báo và 29 kiểm tra an toàn đạt; ba quy tắc Guard RDS private/S3 private/mã hóa đạt. AWS validate-template nhận tham số mới. Chưa có kết quả CI hay deploy thành công cho bản sửa này.

## Chuẩn bị AWS không tên miền — 28/11/2026

- Template hiện tại dùng CloudFront VPC origin, URL HTTPS AWS cấp, website mặc định disabled; yêu cầu binding nhóm CloudFront quản lý và origin CORS chính xác trước công khai. Không có ALB/NAT Gateway/Lambda/Docker/AI trong baseline.
- Local cfn-lint 1.58.0/schema Sydney: 0 lỗi/cảnh báo, 27 kiểm tra an toàn template; ba quy tắc Guard RDS public/S3 public/mã hóa đạt. Không coi đó là chứng nhận tuân thủ toàn bộ.
- [CI Linux bản mã `34eca20` đã đạt](https://github.com/thedau/smart-lms/actions/runs/46119136585): 51 unit backend, 56 frontend và 11 kiểm tra công cụ; 27 kiểm tra template; 14 kiểm tra nginx thật; 16 kiểm tra migration tệp; 12 hành trình Chromium (10,9 phút); 628 kiểm tra API PostgreSQL 17 và 54 kiểm tra backup/restore đủ 46 bảng/tài liệu. Runtime npm audit báo 0 lỗ hổng.
- Gói JavaScript đầu 311.860 byte/gzip 96.078 byte giữ trong ngân sách. Mô phỏng 20 sinh viên có 0 lỗi và 20/20 điểm đúng; không phải năng lực máy chủ vận hành. Dữ liệu IP AWS công khai được kiểm tra riêng cục bộ, sinh được 89 prefix origin-facing hợp lệ.
- CI deploy job được bỏ qua. Nginx/schema/API đạt không thay thế việc thử systemd, CloudWatch Agent, quyền RDS/S3, mail, reboot và restore trên project AWS thật.
- Kiểm tra sống ngày 28/11 trả AWS_LOGIN_REQUIRED. Chưa xác nhận plan/credit/quota/quyền hiện tại, chưa tạo change set mới, chưa execute/cấp phát hoặc thử runtime EC2/RDS/S3/SES thật. Không bật deploy AWS.
- Hướng dẫn: [triển khai](aws-deployment.md), [dịch vụ](aws-services.md). Chỉ đường công khai dùng HTTPS; đoạn API trong VPC dùng HTTP riêng, không phải TLS tận nginx.

## Trộn đề và phân tích câu hỏi — 27/11/2026

- 105 unit test đạt (49 backend, 56 frontend); build hai phần đạt. Gói JavaScript đầu khoảng 312 KB, gzip 96 KB, nằm trong ngân sách. Không thêm thư viện runtime cho trộn/thống kê.
- 108 kiểm tra riêng đạt: lưu thứ tự lượt làm, đáp án sau trộn, nội dung chốt, phiên bản lịch sử, câu bỏ trống, tự luận chờ chấm, phân quyền, bộ lọc ký tự đặc biệt, phân trang và CSV. Có kiểm tra khoảng trắng trong đáp án khớp cách chấm điểm.
- PostgreSQL 18 cục bộ: bộ API đầy đủ đạt; sao lưu/khôi phục đạt 54 kiểm tra đủ 46 bảng/tài liệu. Luồng mới chạy riêng thêm 32 yêu cầu HTTP và 34 đối chiếu, trên API mới sau sửa chuẩn hóa khoảng trắng. Tất cả dùng database và cổng kiểm thử riêng.
- Ba hành trình giao diện liên quan đạt (1,5 phút): tạo/công bố/chấm/lưu trữ đề cũ; tài khoản/điện thoại; bật trộn, tiếp tục sau tải lại, chấm đúng, cấm sinh viên xem báo cáo, lọc và tải CSV. Ảnh desktop và điện thoại 390 px đã được xem; không tràn ngang.
- Hồi quy liên quan đạt: 30 core-LMS, 49 teaching-efficiency, 14 exam-authoring, 12 personal-study và 14 course-progress.
- [CI Linux bản mã `2434a56` đã đạt](https://github.com/thedau/smart-lms/actions/runs/45991075772): 105 unit (49 backend, 56 frontend), 108 kiểm tra mới, 12 hành trình Chromium (10,8 phút), 627 kiểm tra API PostgreSQL 17 và 54 kiểm tra backup/restore đủ 46 bảng/tài liệu. Kiểm tra thư viện báo 0 lỗ hổng. Mô phỏng 20 sinh viên có 0 lỗi và 20/20 điểm cuối đúng; không phải số đo năng lực máy chủ vận hành.
- Các dịch vụ kiểm thử cục bộ đã dừng và database thử riêng đã được dọn. Bước triển khai AWS trên CI được bỏ qua; các mục vận hành thật đã hoãn giữ nguyên.

## Chấm tự luận và nhập Excel/CSV — 27/11/2026

- Build backend/frontend đạt; 100 unit test đạt (45 backend, 55 frontend). Backend audit sau khi thêm bộ đọc Excel vẫn 0 lỗ hổng; không thêm thư viện Excel vào frontend.
- 49 kiểm tra mới đạt: rubric được chốt, quy đổi điểm, lịch sử thành phần, chống ghi đè đồng thời, phân quyền, thời điểm công bố, sửa điểm qua yêu cầu xem lại, hàng đợi chấm, CSV nhiều dòng/nháy, Excel mẫu/công thức, giới hạn giải nén và receipt nhập.
- Bộ trình duyệt riêng cho chức năng mới đạt (24 giây): tải mẫu Excel, lỗi theo dòng CSV, nhập nháp, soạn rubric, giữ/mở lại nháp chấm, điểm quy đổi, chuyển bài tiếp theo và xem lịch sử; kiểm tra bố cục điện thoại. Tệp mẫu .xlsx được tạo bằng Artifact Tool, render kiểm tra và đọc lại bằng bộ đọc của ứng dụng.
- Hồi quy độc lập đã qua: 103 classroom-scale, 125 teaching, 68 workflows, 12 question-transfer, 48 readiness, 14 exam-authoring và 30 core-LMS. Giữ nguyên đối chiếu dữ liệu cũ; fixture rút gọn của hai bộ cũ đã thêm cột rubric mới.
- Gói JavaScript đầu 311.838 byte, gzip 96.073 byte, nằm trong ngân sách. Rubric và bộ nhập vẫn thuộc màn hình tải sau.
- Toàn bộ 11 hành trình giao diện cục bộ đạt (9,1 phút); bảo vệ phản hồi tải bài đến muộn được kiểm tra lại riêng sau sửa (25 giây), kể cả rời trang rồi mở lại cùng bài. Các tiến trình kiểm thử cục bộ đã dừng.
- [CI Linux bản mã `560f018` đã đạt](https://github.com/thedau/smart-lms/actions/runs/45977248819): 100 unit (45 backend, 55 frontend), 49 kiểm tra mới, 11 hành trình Chromium (8,8 phút), 566 kiểm tra API PostgreSQL 17 và 54 kiểm tra backup/restore đủ 46 bảng/tài liệu. Mô phỏng 20 sinh viên có 0 lỗi và 20/20 điểm cuối đúng; chỉ là môi trường kiểm thử riêng, không phải năng lực máy chủ vận hành.
- Audit 0; bước deploy AWS được bỏ qua. Lượt CI `45974795404` hủy sau khi được thay bằng bản bảo vệ điều hướng cuối. Chưa triển khai AWS, email thật hoặc máy chủ vận hành.


## Bỏ AI, giữ hoàn chỉnh chức năng LMS — 26/11/2026

- Gỡ giao diện/API/provider/CLI AI và Bedrock SDK; hàng đợi xử lý tài liệu độc lập, tải lên + tạo job cùng transaction. Giữ câu hỏi/bài làm/điểm/lịch sử cũ.
- Database mới không cần extension. Migration thử với cột pgvector thật, job đang chạy và dữ liệu điểm cũ: 30 kiểm tra đạt. Kiểm tra đối chiếu nguyên bản câu hỏi, snapshot, bài làm và nhận xét/điểm.
- Build backend/frontend đạt; 97 unit test đạt (42 backend, 55 frontend). Kiểm thử AI cũ đã gỡ cùng chức năng; không tính chúng vào tổng mới.
- Các bộ độc lập đạt: 68 workflow, 125 teaching, 48 readiness, 103 classroom-scale, 28 security/performance; thêm các kiểm tra nháp đề, lớp, ghi chú, lịch, nhập câu hỏi, tiến độ và soạn đề.
- JavaScript tải đầu 311.551 byte, gzip 95.957 byte; không đóng gói màn hình AI.
- `cfn-lint` 1.58.0 không báo lỗi; cfn-guard 3.2.1 đạt ba quy tắc S3 public-read, S3 encryption, RDS private. Đây là kiểm tra cục bộ, chưa xác nhận triển khai AWS.
- Backend `npm install`/audit báo 0 lỗ hổng. Không triển khai hoặc đổi traffic AWS.
- Cục bộ: 10/10 hành trình trình duyệt desktop/mobile đạt (9 phút). Bản chỉnh mô tả cuối đã build và kiểm tra lại hành trình cả ba vai trò (22 giây).
- API trên PostgreSQL 18 thật, database thử nghiệm riêng: 566 kiểm tra đạt; 0 HTTP 5xx trong log. Sao lưu/khôi phục: 54 kiểm tra đạt, đối chiếu đủ 46 bảng và byte tài liệu. Database thử nghiệm do runner tạo đã được xóa và máy chủ thử nghiệm đã dừng.
- Mã nguồn `75261b9` đã được [CI Linux xác nhận thành công](https://github.com/thedau/smart-lms/actions/runs/45776576961): 97 unit test, 30 kiểm tra migration/tài liệu mới, 10 hành trình UI (9,6 phút), 565 kiểm tra API PostgreSQL 17, 54 kiểm tra backup/restore và đủ 46 bảng. Số kiểm tra API cục bộ là 566 vì số lần thăm dò trạng thái job phụ thuộc thời gian xử lý.
- Tải lớp học trên CI: 20 sinh viên đồng thời, 0 lỗi, 20/20 điểm cuối đúng. Đây là môi trường PGlite riêng qua giao thức PostgreSQL, không đại diện năng lực vận hành thật.
- Bước deploy AWS được bỏ qua đúng điều kiện workflow; không cấp phát tài nguyên hoặc chuyển traffic. Run trước `45776116667` được hủy sau khi bản chỉnh mô tả cuối thay thế.

Các kết quả AI/pgvector phía dưới thuộc phiên bản lịch sử; không phải chức năng của bản hiện tại.


Hoàn thiện phiên riêng theo thiết bị, thu hồi token/URL tải cục bộ; DOCX kiểm tra cấu trúc/CRC/kích thước thực; PDF parser cập nhật và xử lý bằng tiến trình con có giới hạn; danh mục cursor tại máy chủ; slot giới hạn ZIP/tài liệu và tải tệp. Bổ sung kịch bản 20 sinh viên và phép đo trình duyệt trên bản đóng gói.

Đã đạt cục bộ: build, 113 unit tests, 103 kiểm tra mới, các đối chiếu HTTP mới, toàn bộ 9 hành trình giao diện Windows (9,1 phút), 125 giảng dạy, 68 workflow và 48 readiness. Fixture 20 sinh viên không có lỗi, 20/20 kết quả đúng, p95 lưu đáp án khoảng 138 ms. Đăng nhập đồng thời p95 8,58 giây còn cần tối ưu. Điện thoại giả lập ba lượt: LCP trung vị 1.720 ms, CLS 0,074, INP 216 ms (còn mức cần cải thiện). Đây là phép đo lab/PGlite localhost, không phải sức chứa máy chủ thật.

[CI bản `6e2ca4f` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43404920467): build, 113 unit tests, 103 kiểm tra mới, 125 giảng dạy, 68 workflow, 48 readiness, 9 hành trình Chromium/Linux (8,6 phút), 620 kiểm tra API và 53 kiểm tra khôi phục đủ 45 bảng/tài liệu/pgvector thật. Gói JavaScript ban đầu 312.317 byte/96.208 byte gzip đạt ngân sách. Mô phỏng lớp độc lập trên Linux đạt 20/20 kết quả đúng, 0 lỗi; p95 lưu đáp án 122 ms và nộp bài 168 ms. Số đối chiếu API có thể chênh nhẹ theo số lượt thăm dò tác vụ nền. Bước triển khai đã được bỏ qua.

Chi tiết, giới hạn và nguồn tham khảo: [classroom-scale.md](classroom-scale.md). Migration mới yêu cầu các phiên cũ đăng nhập lại; chưa triển khai hoặc chạy migration trên máy chủ vận hành.

# Bảo mật và hiệu năng — 13/11/2026

Bổ sung giới hạn đăng nhập theo email trong database (giữ giới hạn IP), thu hồi liên kết tải cục bộ theo phiên, xử lý JSON hỏng/quá lớn an toàn và dọn token/bộ đếm cũ theo lô. Giao diện tách mã theo màn hình, có phục hồi khi tải màn hình lỗi và kiểm tra ngân sách gói tải; tổng quan lọc lớp đúng phạm vi trước khi tính thống kê, kèm chỉ mục hỗ trợ.

Đã đạt cục bộ: build, 111 unit tests, 28 kiểm tra database mới, 30 đối chiếu HTTP mới, toàn bộ 8 hành trình giao diện trên Windows (7,9 phút), 125 kiểm tra giảng dạy, 68 workflow và 48 readiness. Audit runtime backend/frontend báo 0. JavaScript ban đầu đo được 308.522 byte/95.372 byte gzip. Trên fixture 502 lớp công khai, `EXPLAIN ANALYZE` giảm số lần tính thống kê tương quan từ 2.511 xuống 6, giữ nguyên dữ liệu theo vai trò. Đã xem bản đóng gói trên desktop/mobile, thử tải màn hình thất bại và phục hồi.

[CI bản `7534243` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43355734349): build, 111 unit tests, ngân sách JavaScript 308.522 byte/95.372 byte gzip, 28 kiểm tra bảo mật/hiệu năng mới, 125 giảng dạy, 68 workflow, 48 readiness, 8 hành trình Chromium/Linux (7,8 phút) và 608 kiểm tra API với PostgreSQL thật. Diễn tập sao lưu/khôi phục đạt 51 kiểm tra, đủ 43 bảng, tài liệu và pgvector thật. Số kiểm tra API có thể chênh nhẹ theo lượt thăm dò tác vụ nền. Bước triển khai đã được bỏ qua.

Chi tiết, giới hạn và nguồn tham khảo: [security-performance.md](security-performance.md). Chưa triển khai AWS, chưa chạy migration trên máy chủ vận hành.

# Cải thiện UI/UX — kiểm chứng 13/11/2026

Điều hướng lớp được nhóm theo học tập, bài tập/kết quả và quản lý; desktop dùng danh sách bên trái, điện thoại dùng bộ chọn cố định. Menu lớp gom sao chép/lưu trữ/xóa. Khu vực việc cần làm có phân cấp rõ hơn và phản hồi tải/lỗi. Danh sách bài nộp có bộ lọc, chọn trên trang, bộ đếm xuyên trang và nút tải chỉ bật khi đã chọn.

Các hộp thoại được đưa ra ngoài lớp nội dung ẩn của menu, giữ bàn phím trong vùng tương tác, khóa nền và quay về vị trí mở khi đóng. Biểu mẫu khóa điều khiển khi gửi, ngăn đóng hộp thoại trong lúc lưu và đưa bàn phím đến thông báo lỗi. Điều hướng điện thoại có nút đóng, Escape và liên kết đến nội dung chính; thanh đầu trang và đồng hồ thi được bố trí để không che nhau.

Đã đạt cục bộ: build, 109 unit tests và toàn bộ **7 hành trình giao diện** (7,1 phút), gồm hành trình UX mới kiểm tra menu/hộp thoại/bộ lọc/chọn bài, giữ hộp thoại khi mạng chậm, cùng bốn độ rộng 390/768/1024/1440 px. Đã xem ảnh desktop, điện thoại, menu điều hướng và biểu mẫu của giảng viên/sinh viên. Kiểm tra trình duyệt dùng Microsoft Edge trên Windows; CI dùng Chromium trên Linux. Đây là kiểm tra tự động và xem ảnh, chưa thay thế nghiệm thu người dùng thật hoặc đánh giá toàn bộ WCAG.

[CI bản `1ef7348` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43222183432): build, 109 unit tests, 7 hành trình giao diện trên Chromium/Linux (6,6 phút), 68 kiểm tra workflow, 125 kiểm tra giảng dạy, 48 readiness và 578 kiểm tra API. Diễn tập sao lưu/khôi phục đạt 50 kiểm tra với đủ 42 bảng, tài liệu và pgvector thật; audit thư viện báo 0. Bước triển khai đã được bỏ qua, chưa triển khai AWS. Hướng dẫn: [user-guide.md](user-guide.md).

# Việc cần làm và công cụ lớp học — kiểm chứng 12/11/2026

Bản `794ff0e` hoàn thiện nhóm 1–3 (công việc theo vai trò, lịch chung/nhắc hạn và tiêu chí chấm bài tập), sau đó nhóm 4–6 (gia hạn riêng có lịch sử, lọc/tải bài nộp và nhận xét mẫu, sao chép nội dung vào lớp riêng mới).

Đã đạt cục bộ: build, 109 unit tests, 68 kiểm tra mới, 125 kiểm tra hồi quy giảng dạy, 48 readiness và 579 kiểm tra API đầy đủ. Kiểm tra API mới có các cặp ghi đồng thời cho gia hạn, điểm tiêu chí, mẫu nhận xét và sao chép; ZIP được giải nén và đối chiếu với lần nộp chính thức. Hai hành trình mới và các hành trình cũ đã đạt theo nhóm, với điều tiết thời gian theo hạn mức API thực.

Diễn tập PostgreSQL 18 đạt 50 kiểm tra khôi phục đủ 42 bảng, hai khung nhìn hạn hiệu lực và byte tài liệu/bài nộp; vector trong diễn tập Windows là mảng thử nghiệm. Audit backend báo 0; JSZip được khai báo trực tiếp cùng phiên bản 3.10.2 đã có trước trong cây phụ thuộc.

[CI bản `794ff0e` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43211210932): 109 unit tests, 68 kiểm tra mới, 125 kiểm tra hồi quy giảng dạy, 48 readiness, 578 kiểm tra API, sáu hành trình giao diện và 50 kiểm tra khôi phục đủ 42 bảng/hai khung nhìn/tệp với pgvector thật. Số kiểm tra API có thể chênh nhẹ giữa các lần chạy do số lượt thăm dò tác vụ nền. Bước triển khai được bỏ qua theo cấu hình push. Hướng dẫn: [course-workflows.md](course-workflows.md). Chưa triển khai AWS, không thay đổi AI; email thật, máy chủ vận hành, sao lưu định kỳ và nghiệm thu người dùng thật vẫn tạm hoãn theo phạm vi đã thống nhất.

Các ghi nhận bên dưới thuộc những đợt trước.

# Sáu luồng giảng dạy — kiểm chứng 12/11/2026

Bản chức năng `cf2316c` hoàn thiện công bố kết quả theo chính sách, bài tập nộp tệp và giữ các lần nộp, thông báo tập trung, tổng kết theo trọng số, hỏi đáp bài giảng và yêu cầu xem lại điểm. Bản đang soạn không thay thế lần nộp chính thức; chỉ chủ bài thấy phần chưa nộp. Lớp có bài làm hoặc nháp bài tập được bảo vệ khỏi xóa, dùng lưu trữ để giữ lịch sử.

Đã đạt cục bộ: build, 108 unit tests; 125 kiểm tra chức năng/quyền/nâng cấp mới; 48 kiểm tra readiness; bốn hành trình giao diện desktop/mobile, cùng kiểm thử giao diện bổ sung cho bản soạn chưa nộp khi giảng viên chấm. API mới đạt 33 kiểm tra HTTP và 40 đối chiếu, gồm gửi/chấm/phúc khảo đồng thời. Audit backend và frontend đều 0. Diễn tập PostgreSQL 18 khôi phục đúng 37 bảng và byte hai tệp tài liệu/bài nộp; vector của diễn tập Windows dùng mảng thử nghiệm. Hình giao diện điện thoại đã được kiểm tra không tràn ngang.

Bộ API đầy đủ cục bộ đã đạt 554 kiểm tra. [CI PostgreSQL 17/pgvector cho bản `cf2316c` đã đạt toàn bộ](https://github.com/thedau/smart-lms/actions/runs/43202422323): 108 unit tests, 125 kiểm tra chức năng mới, 48 readiness, 554 kiểm tra API, bốn hành trình giao diện, 43 kiểm tra sao lưu/khôi phục đủ 37 bảng và hai tệp với pgvector thật. Bước triển khai được bỏ qua theo cấu hình push; chưa thay đổi hạ tầng hoặc traffic. Hướng dẫn: [teaching-workflows.md](teaching-workflows.md). Chưa triển khai AWS, chưa bật email thật hoặc sao lưu định kỳ trên máy chủ vận hành. Nghiệm thu của giảng viên/sinh viên thật vẫn là bước riêng.

Các ghi nhận dưới đây thuộc những đợt trước.

# Cập nhật bảo mật và nghiệm thu — 12/11/2026

Backend audit trước cập nhật có ba cảnh báo moderate; sau override phạm vi TypeORM → glob 14.0.2 → minimatch 11.0.1, audit toàn backend và runtime đều báo 0. Build đạt; 106 unit tests (gồm tương thích glob/TypeORM) và ba hành trình giao diện desktop/mobile đạt cục bộ. CI đạt toàn bộ trên commit `462f8cc`: [run 43155151073](https://github.com/thedau/smart-lms/actions/runs/43155151073), gồm audit runtime 0 cảnh báo, 106 unit tests, ba luồng giao diện, phục hồi PostgreSQL/pgvector và kiểm tra API đầy đủ.

Đã mở rộng kiểm thử lớp riêng do giảng viên tạo trên giao diện, upload/xử lý tài liệu, hai sinh viên tham gia qua mã mời, hoàn thành bài học, ghi chú riêng và thu hồi mọi phiên. Chỉ dùng dữ liệu thử; chưa nghiệm thu bởi người dùng thật. Email/máy chủ/nơi sao lưu vận hành tạm gác theo yêu cầu.

Xem [thư viện](security-dependencies.md) và [biên bản nghiệm thu](acceptance.md). Các kết quả bên dưới được giữ theo thời điểm; ba cảnh báo moderate trong ghi nhận trước đã được xử lý ở đợt này.

# Kiểm chứng hiện hành — 12/11/2026

Đợt hiện tại chuyển toàn bộ runtime sang Node.js/PostgreSQL trực tiếp; CI tự cài PostgreSQL 17 và pgvector trên runner Linux, triển khai chuẩn bị bằng systemd/nginx. Chưa thực thi triển khai AWS hoặc chuyển traffic.

- Build backend/frontend và 105 unit tests đạt.
- 47 kiểm tra nâng dữ liệu cũ, đề chốt, công bố, lịch sử điểm, phân quyền, lưu trữ lớp, thu hồi phiên và SMTP cục bộ đạt.
- 126 kiểm tra riêng cho dữ liệu lớp/ghi chú, đề, lịch, tiến độ, nhập câu hỏi, chat và phục hồi chỉ mục đạt.
- Hai hành trình giao diện desktop/mobile đạt: giảng viên công bố/chấm/sửa điểm/lưu trữ; sinh viên học/tìm/nộp/xem điểm; điều hướng mobile và tài khoản.
- Diễn tập PostgreSQL 18 riêng: 31 kiểm tra đạt, 26 bảng và byte tài liệu khớp sau phục hồi. Máy cục bộ chưa có pgvector; fixture riêng cho embedding dùng real[]. CI PostgreSQL 17 đã đạt cùng 31 kiểm tra với pgvector thật, gồm dữ liệu vector trong bản phục hồi.
- Shell release/CI đạt kiểm tra cú pháp; CloudFormation cfn-lint đạt và cfn-guard PASS với ba quy tắc hiện có (S3 mã hóa/chặn public, RDS private). Các kiểm tra này không xác nhận vận hành thực tế hoặc quyền/quota AWS.
- API đầy đủ đạt 515 kiểm tra trên môi trường local. CI đạt toàn bộ trên commit `0926390`: [run 43152077044](https://github.com/thedau/smart-lms/actions/runs/43152077044). Native PostgreSQL/pgvector, 105 unit tests, 47 readiness checks, hai hành trình giao diện, phục hồi database/tệp và 515 kiểm tra API đều đạt; bước triển khai bị bỏ qua. SMTP thật chưa cấu hình; thử SMTP chỉ gửi tới hộp thư cục bộ. Chưa kiểm tra vận hành Linux/systemd trên EC2 thật.
- Audit dependency hiện có ba cảnh báo mức moderate theo chuỗi glob/minimatch/TypeORM; không có high/critical. Không nâng phiên bản ORM lớn trong đợt thay runtime.

Các phần dưới là ghi nhận lịch sử theo thời điểm, có thể mô tả cấu hình trước đây.

# Nhật ký kết quả kiểm tra

## Soạn, sửa và tạo bản sao bài kiểm tra ngày 05/11/2026

- Hoàn thành đợt 10: form đề có nháp, tìm câu/đổi thứ tự/điểm, xem trước; sửa cấu hình khi chưa có lượt làm; tạo bản sao với lịch mới; đối chiếu phiên bản và chống gửi lặp lần tạo. Xem [exam-authoring.md](exam-authoring.md).
- Build hai ứng dụng đạt; **48 backend + 57 frontend tests**, **14 kiểm tra SQL riêng** và **502 kiểm tra API + database tổng thể** đạt. Có kiểm tra rollback giữa chừng, giữ snapshot/deadline và hai request sửa/bắt đầu đồng thời chỉ một thành công. Không tăng giới hạn yêu cầu API.
- Browser QA xác nhận khóa sửa đề có lượt làm, bản sao không mang bài làm, nháp giữ lịch/thứ tự/điểm qua F5, xem trước MCQ/tự luận, lưu rồi sửa bản mới và cập nhật lịch tổng hợp. Viewport 390×844 không tràn ngang. Ảnh local `.data/ux-exam-authoring-preview.png`, `.data/ux-exam-authoring-mobile.png`, `.data/ux-exam-authoring-saved.png`, không commit.
- Migration `ExamAuthoring1793836800002` cần chạy trước backend mới; giữ dữ liệu cũ. Câu hỏi vẫn theo ngân hàng hiện tại cho lượt bắt đầu mới; snapshot lượt cũ được giữ. Chưa phát hành production, kiểm thử tải hoặc thực thi triển khai AWS; giữ nguyên AI và không gọi model thật.

## Tiến độ học tập của lớp ngày 05/11/2026

- Hoàn thành đợt 9: tổng hợp bài giảng đã đánh dấu, tình trạng bài kiểm tra, trung bình điểm chính thức, tìm/lọc/sắp xếp, chi tiết bài giảng theo sinh viên và CSV đủ kết quả lọc. Xem [course-progress.md](course-progress.md).
- Build hai ứng dụng đạt; **46 backend + 53 frontend tests**, **14 kiểm tra SQL riêng** và **465 kiểm tra API + database tổng thể** đạt. Báo cáo chỉ đọc, không tự nộp bài quá hạn; quyền quản lý lớp được kiểm tra trên cả danh sách, chi tiết và xuất tệp.
- Browser QA lớp mẫu 28 người/3 bài xác nhận trang 25+3, tỷ lệ và điểm có số thập phân, điểm chờ chấm không thành điểm 0, F5/Back, chi tiết đã/chưa hoàn thành và mở đúng bài. CSV tải từ trang 2 có đủ 28 dòng. Viewport 390×844 đã sửa tràn ngang; chỉ vùng bảng cuộn riêng, nhãn trạng thái không đè cột khác.
- Ảnh `.data/ux-course-progress.png`, `.data/ux-progress-detail.png`, `.data/ux-progress-mobile.png` và CSV trong `.data`, không commit. Không thêm migration, đổi phần AI, gọi model thật hoặc thực thi triển khai AWS. Chưa phát hành lên production hay kiểm thử tải.

## Nhập/xuất ngân hàng câu hỏi ngày 05/11/2026

- Hoàn thành đợt 8: tải mẫu JSON, kiểm tra và xem trước theo câu, xác nhận nhập toàn bộ thành bản nháp, biên nhận chống gửi trùng và xuất theo trạng thái/loại/chủ đề. Xem [question-transfer.md](question-transfer.md).
- Build hai ứng dụng đạt; **44 backend + 50 frontend tests**, 12 kiểm tra SQL nhập/xuất riêng và **423 kiểm tra API + database tổng thể** đạt. Lỗi giả lập sau khi INSERT được rollback cả câu hỏi lẫn biên nhận; không tăng giới hạn yêu cầu hoặc dung lượng body chung của ứng dụng.
- Bản build cuối chạy thêm 9 kiểm tra API tập trung cho NUL/Unicode lỗi, nhập hợp lệ, gửi lại biên nhận và xuất tệp; đều đạt. Đã chạy lại unit và SQL riêng sau thay đổi kiểm tra văn bản.
- Browser QA xác nhận tệp lỗi không thêm câu, preview đáp án/rubric, F5 khôi phục mã lần nhập, nhập hai bản nháp còn sau tải lại, xuất theo chủ đề và đọc lại tệp hợp lệ. Viewport 390×844 không tràn ngang. Ảnh `.data/ux-question-preview.png`, `.data/ux-question-imported.png` và `.data/ux-question-transfer-mobile.png`, không commit.
- Migration `QuestionImports1793836800001` cần chạy trước backend mới; giữ câu hỏi, bài làm và điểm cũ. Chưa phát hành lên production hoặc kiểm thử tải. Giữ nguyên AI, không gọi model thật và chưa thực thi triển khai AWS.

## Lịch bài kiểm tra ngày 05/11/2026

- Hoàn thành đợt 7: lịch tổng hợp theo quyền, lọc ngày/lớp/trạng thái, URL giữ bộ lọc và phân trang, deadline cá nhân theo máy chủ, mở nhanh bài/kết quả và xuất đủ lịch `.ics`. Xem [exam-schedule.md](exam-schedule.md).
- Build hai ứng dụng đạt; 40 backend + 47 frontend tests, 12 kiểm tra SQL lịch riêng và **394 kiểm tra API + database tổng thể** đạt trên PGlite/pgvector tạm. API giữ nguyên giới hạn yêu cầu, không tự nộp bài khi đọc lịch.
- Browser QA xác nhận F5/Back, bộ lọc, chọn nhanh ngày, cảnh báo khoảng ngày sai, mở trang chuẩn bị rồi bắt đầu bài mẫu, hiển thị deadline sớm hơn giờ đóng, tải tệp và DTEND đúng hạn cá nhân. Viewport 390×844 không tràn ngang; ảnh local `.data/ux-schedule.png` và `.data/ux-schedule-mobile.png`, không commit.
- Tệp tải qua trình duyệt được kiểm tra nội dung; chưa xác nhận nhập trên ứng dụng lịch bên ngoài. Không thêm migration, thay đổi phần AI, gọi model thật hoặc thực thi triển khai AWS. Chưa phát hành đợt này lên production hoặc kiểm thử tải.

## Lớp riêng và ôn tập cá nhân ngày 05/11/2026

- Hoàn thành đợt 6: lớp riêng/mã mời, mở/đóng đăng ký và quản lý thành viên; ghi chú riêng có nháp, nguồn, revision và lưu trữ/khôi phục; sổ câu sai dùng snapshot bài đã nộp, đánh dấu ôn riêng và giữ nguyên điểm gốc. Xem [personal-study.md](personal-study.md).
- Build backend TypeScript và frontend TypeScript/Vite đạt. `npm test` đạt 38 backend + 44 frontend tests; 12 kiểm tra SQL riêng và **358 kiểm tra API + database tổng thể** đạt trên PGlite/pgvector tạm. Không tăng giới hạn yêu cầu của API.
- Kiểm tra API xác nhận khách/người ngoài không thấy lớp riêng, mã bị vô hiệu khi đổi/tắt hoặc chuyển giáo viên phụ trách, chủ cũ mất quyền quản lý, payload khóa học không lộ hash, cài đặt từ tab cũ bị từ chối. Ghi chú cách ly theo tài khoản kể cả với giảng viên/admin; nguồn khác lớp bị từ chối; gỡ thành viên chặn truy cập và đăng ký lại giữ nội dung.
- Browser QA hai tài khoản xác nhận tham gia bằng mã, nháp ghi chú phục hồi đúng nguồn, mở bài/tài liệu, lưu trữ/khôi phục, mã cũ bị từ chối sau đổi mã và ghi chú còn sau khi vào lại lớp. Sổ câu sai hiển thị đề đã chốt dù ngân hàng đã sửa, trạng thái đã ôn còn sau F5; ôn lại đúng vẫn giữ bài gốc 0/10. Ảnh local `.data/ux-personal-notes.png`, `.data/ux-wrong-book.png`, không commit.
- Migration `PersonalStudy1793836800000` cần chạy trước backend mới; lớp cũ mặc định công khai/mở đăng ký, giữ bài làm và điểm. Kiểm tra local dùng dữ liệu mẫu, chưa kiểm thử tải hay phát hành lên production. Không đổi tính năng AI, gọi model thật hoặc thực thi triển khai AWS.

## Bảng điểm và thông báo lớp ngày 03/11/2026

- Thêm bảng điểm theo bài kiểm tra, phân trang/lọc, giữ lịch sử người đã rời lớp và xuất đủ CSV theo bộ lọc; chỉ chủ lớp/admin được xem. Thông báo lớp có nháp, revision, trạng thái đọc riêng và lưu trữ/khôi phục. Xem [classroom-tools.md](classroom-tools.md).
- 36 backend + 42 frontend tests, 13 kiểm tra SQL lớp riêng và 265 kiểm tra API tổng thể đạt trên PGlite/pgvector tạm. Build hai ứng dụng đạt. CSV giữ UTF-8, escape dữ liệu và chặn công thức từ tên/email/tiêu đề.
- Browser QA lớp mẫu 28 người xác nhận phân trang 25+3, CSV từ trang 2 vẫn đủ 28 dòng, điểm tạm/điểm chính thức và số thập phân. Hai tài khoản mẫu xác nhận đăng/khôi phục nháp, đọc, sửa, lưu trữ/khôi phục và số chưa đọc cập nhật.
- Migration bổ sung bảng/index, không reset điểm/bài làm. Phần AI giữ nguyên; chưa thực thi triển khai AWS.

## Lưu bài thi và đồng hồ máy chủ ngày 03/11/2026

- Thêm trạng thái lưu đã xác nhận, save tuần tự có phiên bản và xử lý xung đột hai tab; đồng hồ monotonic theo thời gian máy chủ, kiểm tra lại khi hết hạn/kết nối lại. Migration giữ bài thi cũ. Xem [exam-recovery.md](exam-recovery.md).
- 33 backend + 39 frontend tests đạt; build hai ứng dụng đạt; 8 kiểm tra SQL draft riêng và 188 kiểm tra API tổng thể đạt trên PGlite/pgvector tạm. Không tăng giới hạn rate limit của ứng dụng; suite chờ giữa các nhóm request.
- Browser QA xác nhận lưu chậm không mất bản mới, đối chiếu mất ACK, xung đột hai tab với hai cách giải quyết, tải lại giữ bản đã lưu, nộp câu tự luận mới sửa và hết hạn khi mất mạng. Khi kết nối lại sau hạn, máy chủ chấm A đã lưu, không dùng B chỉ còn ở trình duyệt.
- Không thay đổi tính năng AI, gọi model thật hoặc triển khai AWS trong đợt này.

## Lịch sử chat và ngữ cảnh nhiều lượt ngày 03/11/2026

- Lịch sử riêng theo người dùng/khóa học, phân trang bằng UUID cursor, liên kết hội thoại, ngữ cảnh nhiều lượt có giới hạn và mở tài liệu từ trích dẫn. Migration bổ sung provider/index, giữ dữ liệu cũ. Xem [chat-history.md](chat-history.md).
- 31 backend + 29 frontend tests đạt; 11 kiểm tra SQL lịch sử riêng đạt. Bộ API tổng thể đạt 183 kiểm tra trên database PGlite/pgvector tạm. HTTP provider giả lập riêng đạt 22 kiểm tra gồm ngữ cảnh thật trong prompt, không gọi model thêm khi gửi trùng, chặn đồng thời, thử lại sau lỗi và enrollment bị thu hồi trong lúc chờ.
- Browser QA xác nhận tạo chat/hỏi tiếp, tải lại giữ đúng URL/nội dung, mở tài liệu nguồn và đổi khóa học khi đang xử lý không lẫn câu trả lời. Provider giả lập phục vụ kiểm tra luồng, chưa xác nhận chất lượng mô hình thật. Không triển khai AWS trong đợt này.

## Học tiếp và đường dẫn bài học ngày 02/11/2026

- Thêm ghi nhớ bài/tài liệu của từng tài khoản trong trình duyệt, số trang PDF và deep link từ lộ trình. URL giữ tab/lesson/document; dữ liệu và quyền truy cập vẫn qua API.
- 28 backend + 26 frontend tests đạt; frontend TypeScript/Vite build đạt. Browser QA trên database tạm xác nhận F5 giữ bài, PDF mở lại trang 7/14, Back/Forward và link lộ trình đến đúng bài. Xem [learning-resume.md](learning-resume.md).
- Đợt 1 đã push ở `213ba76`; đã giữ endpoint Render mặc định và kiểm tra override `/api/v1` trong build deploy AWS để tránh chuyển traffic sớm. Chưa thực thi hạ tầng AWS.

## Đăng nhập và bản nháp form ngày 02/11/2026

- Hoàn thành đợt cải thiện đầu: HTTP deadline/phục hồi phiên, trạng thái chờ và thử lại đăng nhập, bố cục mobile, tự lưu/khôi phục/bỏ nháp bài giảng và câu hỏi. Xem [ux-improvements.md](ux-improvements.md).
- 28 backend + 19 frontend tests đạt; backend/frontend build đạt. Browser QA dùng database tạm trong bộ nhớ, xác nhận giữ nháp qua tải lại, xóa sau lưu/đăng xuất, và giữ dữ liệu khi chuyển loại câu hỏi.
- Đợt 1 đã push ở `213ba76`, đợt 2 ở `7da2672`; kiểm thử dùng dữ liệu local, không thực thi triển khai AWS.

## AWS preflight tại Sydney ngày 02/11/2026

- AWS MCP đã xác minh STS/profile `smart-lms`; Free Plan ACTIVE còn 100 USD credit. Chi tiết tại [aws-preflight.md](aws-preflight.md).
- Sửa template/env sang Sydney, chặn RDS khác Region và Bedrock profile liên vùng; tự sinh origin secret qua Secrets Manager, GitHub deploy role là tùy chọn mặc định tắt do OIDC bị SCP từ chối.
- Backend/frontend build đạt; 28/28 unit test, 8/8 kiểm tra reindex tạm đạt. cfn-lint không lỗi/cảnh báo; ba quy tắc Guard về private RDS/private S3/mã hóa S3 đạt.
- CloudFormation ValidateTemplate và change set preflight đạt, không VALIDATION_ERROR. Change set 33 tài nguyên chưa execute; stack ở REVIEW_IN_PROGRESS, chưa cấp phát máy/database/bucket ứng dụng.
- Bedrock gọi thật bị chặn do project đang xác minh. Chưa chuyển dữ liệu hoặc traffic thật; origin HTTP cần hoàn thiện HTTPS trước bước đó. Chi phí cơ sở khoảng 48,04 USD/tháng chạy liên tục, chưa gồm AI/lưu lượng/các dịch vụ phụ.

## Chuẩn bị chuyển toàn bộ backend sang AWS ngày 02/11/2026

- AWS là profile production chính: EC2/NestJS, RDS/pgvector, S3, Bedrock và CloudWatch. Frontend mặc định gọi `/api/v1` cùng origin; hosting frontend riêng phải đặt `VITE_API_BASE` khi build. Chưa thay đổi website đang chạy.
- Thêm kiểm tra cấu hình AWS offline trước release, sao chép file có SHA-256/conditional PUT và tạo lại embedding theo transaction. Các lệnh chuyển dữ liệu mặc định chỉ xem trước, không tự gọi model hoặc sao chép file. Chưa chạy `--apply` trên dữ liệu thật.
- Backend/frontend build đạt; 27/27 unit test đạt; 8/8 kiểm tra reindex bằng PostgreSQL/pgvector tạm đạt, bao gồm lỗi model giữa chừng, sai chiều, vector lỗi và jobs đang hoạt động. Rollback giữ nguyên vector, nội dung và identity cũ.
- Toàn luồng API đạt 152 kiểm tra bằng PGlite/pgvector cùng API trên cổng riêng và thư mục uploads tạm, không dùng database hoặc tài liệu hiện tại. Đây không phải kiểm thử tải RDS.
- CloudFormation đạt cfn-lint 1.58.0; git diff không có lỗi whitespace. Chưa có AWS CLI/session cấu hình trên máy nên chưa tạo stack, chuyển Neon/Supabase thật hoặc kiểm chứng S3/RDS/Bedrock trên tài khoản đích. môi trường máy chủ cũng chưa chạy; build container/release cần kiểm tra trên EC2.
- Quy trình triển khai và chuyển dữ liệu: [aws-deployment.md](aws-deployment.md), [aws-migration.md](aws-migration.md).

## Thời gian chờ Gemini ngày 26/10/2026

- Đã xác nhận thực tế: sau khi chủ dự án đổi EMBEDDING_MODEL_ID từ hash-v1 sang gemini-embedding-2, Bài 1 được xử lý lại thành Sẵn sàng và đọc được chữ trên website. Lần tạo 3 câu bằng Gemini thật chạm deadline 25 giây của adapter, chưa tạo câu nháp nào.
- Tăng deadline sinh nội dung lên 90 giây; giữ embedding và danh sách model ở 25 giây. Thông báo hết thời gian chờ dùng tiếng Việt, không lộ request hoặc key. Gemini 3.1 Flash-Lite dùng mức suy luận minimal, Gemini 3 text khác dùng low; không gửi cấu hình Gemini 3 cho model cũ hoặc model image/live/TTS. Health trả thêm revision của Render để đối chiếu bản đã triển khai.
- Backend build và 24/24 unit test đạt, gồm tham số suy luận tương thích và lỗi timeout an toàn. CI sẽ kiểm tra lại toàn luồng API; cần thử lại trên Render sau khi deploy để xác nhận Gemini trả nội dung thật.

## Chẩn đoán Gemini và xử lý lại tài liệu ngày 26/10/2026

- Trên website thật đã tạo khóa Điện toán đám mây, bài giảng và upload PDF Bài 1. Lưu file và đọc lại từ storage hoạt động, nhưng lập chỉ mục thất bại với Gemini HTTP 404 ở bước embedding. Không coi cấu hình health `gemini` là bằng chứng model thực sự gọi được.
- Thêm phần Kiểm tra model Gemini trong trang Tài khoản của admin: gọi models.list từ backend bằng header riêng, phân biệt model hỗ trợ embedContent/generateContent, không gửi key xuống trình duyệt, không tự chọn model thay thế hoặc thay đổi không gian embedding.
- Thêm Xử lý lại cho tài liệu thất bại. Quyền chỉ dành cho chủ khóa học/admin, giữ nguyên file và bản ghi tài liệu; tạo job và cập nhật trạng thái trong cùng transaction, dùng chung giới hạn tác vụ AI. Sinh viên không gọi lại được, tài liệu ready không bị xử lý lại ngoài ý muốn.
- Backend/frontend build đạt, 22/22 unit test đạt; 107 kiểm tra API + PGlite/pgvector đạt, gồm truy cập danh sách model chỉ dành cho admin và retry không upload trùng. Test danh sách model giả lập xác nhận phân trang, lọc metadata, key nằm trong header và không lộ lỗi trả về chứa key.

## Đọc tài liệu và tự luyện AI cho sinh viên ngày 26/10/2026

- Backend/frontend build đạt; 20/20 unit test đạt. Lệnh kiểm tra API với database PGlite + pgvector mới trong bộ nhớ đạt 89 bước, bao gồm quyền truy cập tài liệu, khóa học, tác vụ riêng của sinh viên và giới hạn số câu. Sinh viên không dùng được API tạo câu hỏi chính thức, người ngoài khóa học không đọc tài liệu hoặc tạo bộ luyện tập, giảng viên và sinh viên khác không đọc được tác vụ riêng. Ngân hàng câu hỏi không thay đổi sau khi sinh viên tạo bộ luyện tập.
- File PDF Bài 1 do chủ dự án cung cấp đã được thử upload vào môi trường local riêng: trích được 16.982 ký tự, lưu 8 chunks, mở nội dung chữ qua giao diện sinh viên. Đã tạo 3 câu, chọn đáp án và kiểm tra kết quả 2/3, xác nhận hiển thị đáp án/giải thích và màu câu sai/đúng. Nội dung PDF không được commit vào Git.
- Bài kiểm tra chuyển đổi chỉ mục 6 tình huống và bootstrap admin 4 tình huống dùng bảng TEMP trong database riêng, không chạm Neon thật. Script bootstrap chỉ cấp admin cho đúng email đã tồn tại, từ chối placeholder/email không tồn tại hoặc khi đã có admin, thu hồi refresh token của đúng tài khoản được cấp quyền.
- Bỏ tham số sampling temperature trong Gemini generation để tương thích các model Gemini mới. Unit test xác nhận request JSON mode và không có temperature.
- Chưa upload tài liệu lên Supabase của website thật hoặc gọi Gemini thật với file này. Tài khoản người dùng hiện chỉ là sinh viên; cần chủ database khởi tạo admin, cấp giảng viên rồi đăng nhập để tiếp tục bước đó. Local dùng provider theo quy tắc để kiểm tra luồng; không coi kết quả này là kiểm thử chất lượng Gemini.

## Khôi phục cấu hình embedding trên Render ngày 25/10/2026

- Backend build và 18/18 unit test đạt. Sáu kiểm tra database với PGlite + pgvector tạm trong bộ nhớ đạt: danh tính demo cũ được chuẩn hóa mà không đổi vector; chỉ mục rỗng chuyển sang Gemini và khởi tạo lại được; chỉ mục có vector bị chặn; tác vụ pending/running bị chặn; đổi số chiều bị chặn. Các trường hợp bị chặn giữ nguyên metadata và dữ liệu.
- Thêm cùng bài kiểm tra database vào GitHub Actions với PostgreSQL + pgvector thật. Bài kiểm tra dùng bảng TEMP theo connection và rollback toàn bộ, không thay đổi các bản ghi ứng dụng.
- Lỗi cấu hình giờ ghi rõ provider/model/số chiều đã lưu và được yêu cầu, số chunks và tác vụ đang chờ/chạy. Không có API key, nội dung tài liệu hoặc chuỗi kết nối trong thông báo này. Chưa đọc hoặc sửa database Neon của chủ dự án.

## Provider Gemini ngày 25/10/2026

- Thêm provider Gemini trực tiếp qua REST cho sinh nội dung/JSON và embedding, không thêm SDK. Giữ HTTP, Bedrock và chế độ theo quy tắc.
- Backend build đạt; 18/18 unit test đạt. Test mới xác nhận key chỉ nằm trong header phía server, nội dung system/user và JSON mode gửi đúng, không trả các phần reasoning, embedding đúng 1024 chiều và được chuẩn hóa. HTTP 429, câu trả lời rỗng, sai số chiều, vector zero và model ID sai đều bị từ chối.
- `npm run ai:check -- --help` đạt. Lệnh kiểm tra thật chỉ gọi model sau khi có cấu hình/key; dùng văn bản thử, không in key hoặc vector.
- Chưa có key Gemini của chủ dự án, chưa xác nhận gọi model thật hoặc quota của tài khoản. Không tự đổi provider đang chạy, không tự chuyển chỉ mục hoặc gửi dữ liệu khóa học tới Gemini trong lần kiểm tra này. Xem [hướng dẫn kích hoạt và lưu ý vector cũ](gemini-ai.md).

## Sửa lỗi build Render ngày 25/10/2026

- Đổi cặp `module`/`moduleResolution` backend sang `Node16`, bỏ chế độ `node`/`node10` cũ. Backend vẫn xuất CommonJS vì package backend không khai báo `type: module`.
- Khóa TypeScript 5.9.3 và gọi compiler local bằng đường dẫn rõ ràng. Build command Render là `npm ci --include=dev && npm run build` để không bỏ mất compiler và type declarations khi `NODE_ENV=production`. CI cũng cài/build trong môi trường production để phát hiện lỗi tương tự.
- Cài mới trong thư mục tạm riêng, `NODE_ENV=production`, build và 14/14 unit test đạt. Không thay thế database hoặc file upload local đang dùng.
- Luồng API với bản backend đã build, database PGlite/pgvector tạm riêng và runtime Node 22.23.4: migration, seed thử và 66 kiểm tra tích hợp đạt, gồm upload/xử lý/tải tài liệu, đăng nhập và bài thi. Không dùng database Neon thật cho kiểm tra này.
- Khóa Multer 2.5.0 và áp dụng cùng bản vá cho dependency NestJS, loại bản Multer 2.4.0 bị cảnh báo. `npm audit --omit=dev` backend báo 0 vulnerabilities sau thay đổi; không dùng `npm audit fix --force`.
- Chưa xác nhận deploy Render thật thành công; cần deploy commit mới và kiểm tra health/database trên URL dịch vụ.

## Cập nhật Supabase Storage ngày 24/10/2026

- Phương án mặc định: Cloudflare Pages + Render + Neon + Supabase Storage; R2/AWS còn là tùy chọn. Không đổi dữ liệu ứng dụng hoặc đăng nhập sang Supabase.
- Backend TypeScript build thành công; 14/14 test đạt. SDK thật với HTTP transport giả lập xác nhận PUT/GET/DELETE, endpoint có prefix `/storage/v1/s3`, chữ ký đúng region/credentials của Supabase, link tải 300 giây và không gửi header SSE dành cho AWS. Thiếu secrets/region hoặc endpoint không hợp lệ bị từ chối.
- Test hồi quy xác nhận AWS S3 giữ IAM/default credential chain và AES256; R2 giữ region `auto` và credentials riêng; local không cần cloud secrets.
- `storage:check --help` chạy thành công và đã hướng dẫn biến Supabase. Có Blueprint/env mẫu cùng hướng dẫn tạo bucket private và thử upload/download thật.
- Chưa gọi bucket Supabase thật, chưa tạo project/credentials hoặc deploy tới tài khoản của chủ dự án. Kết quả unit test không thay thế kiểm tra quyền truy cập và signed download trên dịch vụ thật.
- Trước thay đổi Supabase, GitHub Actions của commit `42d61c3` đã đạt build/test và integration với PostgreSQL + pgvector: https://github.com/thedau/smart-lms/actions/runs/40106929186. Thông tin chưa có remote CI trong phần lịch sử bên dưới là trạng thái cũ.

## Cập nhật R2 ngày 24/10/2026

- Backend build thành công sau khi thêm provider R2.
- 11/11 test đạt: gồm kiểm tra cấu hình, endpoint, chữ ký và nội dung PUT/GET/DELETE bằng AWS SDK thật với HTTP transport giả lập; signed URL có hạn300 giây; cấu hình SSE-S3 của AWS được giữ nguyên.
- 64 kiểm tra tích hợp API + PostgreSQL local đạt ở lần chạy cuối. Số lần kiểm tra thay đổi theo polling job; đây không phải kiểm tra tài khoản R2 thật.
- `render.yaml` được xác thực theo JSON Schema công bố tại `https://render.com/schema/render.yaml.json`.
- `storage:check --help` chạy thành công. Chưa chạy upload tới bucket R2 thật vì chưa có cấu hình tài khoản/credentials đích.
- Có env mẫu Render + Neon + R2 và hướng dẫn tạo bucket private/token chỉ có quyền trên bucket. Không tạo dịch vụ hoặc thực hiện checkout trên tài khoản bên ngoài.

Các kết quả bên dưới là lần kiểm tra trước khi bổ sung R2.

## Đã chạy

| Kiểm tra | Kết quả |
|---|---|
| Backend TypeScript build | Đạt |
| Frontend TypeScript + Vite production build | Đạt |
| Unit test nghiệp vụ | 6/6 đạt |
| Integration API với PostgreSQL WASM + pgvector, dữ liệu lưu trên đĩa | 65 kiểm tra đạt trong lần chạy cuối |
| Migration và seed chạy lại | Không tạo lại bảng hoặc dữ liệu mẫu đã seed |
| API health, Swagger, Vite HTML qua HTTP | HTTP200 |
| `npm audit --omit=dev` backend | Không có cảnh báo tại lần kiểm tra |
| CloudFormation `cfn-lint` | Không có lỗi/cảnh báo |
| Cấu hình triển khai lịch sử | Đã thay bằng dịch vụ native; xem hướng dẫn hiện hành |
| Workflow YAML và package manifests | Hợp lệ về cú pháp |

Integration kiểm tra đăng nhập, quyền sinh viên, enrollment, ngân hàng câu hỏi, snapshot đề, đáp án không lộ trước nộp, điểm trắc nghiệm, nộp lặp, upload TXT, worker xử lý document, quiz nháp, job không được đọc bởi người khác, RAG có document source, download có hạn, AI đề xuất tự luận, giảng viên xác nhận và job AI không ghi đè điểm giảng viên. Kiểm tra quá hạn xác nhận server dùng draft cuối cùng đã lưu, bỏ qua nội dung sửa gửi sau thời gian đóng. Refresh token cũ bị từ chối sau rotation.

Số kiểm tra tích hợp có thể thay đổi nhẹ theo số lần polling job. Các lần chạy tạo khóa học có tiền tố `Integration` để truy vết dữ liệu thử.

## Chưa xác nhận

- Chưa tạo tài nguyên hoặc triển khai AWS. `cfn-lint` kiểm tra template, không bảo đảm quota, quyền tài khoản, giá hoặc model của tài khoản đích.
- Chưa gọi Bedrock/HTTP provider thật. Bản local dùng demo có nhãn rõ; chưa có số liệu đánh giá chất lượng LLM hoặc load test RDS.
- Công cụ trình duyệt bị từ chối quyền truy cập địa chỉ local. Chưa xác nhận bố cục và thao tác bằng trình duyệt; không có ảnh chụp giao diện được xác minh. Frontend đã build, được kiểm tra hợp đồng dữ liệu với API và phục vụ HTML thành công.

## Lựa chọn triển khai

- Giới hạn tài liệu10MB và100.000 ký tự sau trích xuất; PDF scan cần OCR trước. UI và API dùng cùng giới hạn.
- Điểm AI được lưu riêng trong `ai_suggestion`; chỉ sau khi giảng viên xác nhận mới cập nhật điểm chính thức.
- Lộ trình được tính từ điểm hiện tại theo chủ đề mỗi lần đọc, dùng ngưỡng60%/80%; không lưu snapshot lộ trình cũ để tránh dùng kết quả hết hạn.
- Backend dùng NestJS controllers/guard và TypeORM DataSource/migrations với SQL tham số hóa. Chưa tách mọi bảng thành Entity class; `synchronize` luôn tắt.
- Worker lấy job qua transaction/row lock, có lease10 phút để kết thúc tác vụ bị gián đoạn. Hàng đợi chưa được tách thành service riêng.

Chạy lại: `npm run build`, `npm test`; khởi động ứng dụng local rồi chạy `npm run test:integration`. Xem hướng dẫn AWS và đánh giá AI trước khi thu thập bằng chứng cloud cho báo cáo môn học.
