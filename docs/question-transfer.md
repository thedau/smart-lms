# Nhập và xuất ngân hàng câu hỏi — đợt 8, ngày 05/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Nhập câu hỏi

Trong tab “Ngân hàng câu hỏi” của lớp, giảng viên sở hữu lớp/admin bấm “Nhập tệp”. Có nút tải tệp mẫu gồm trắc nghiệm và tự luận; mẫu cũng có tại [sample-questions.json](sample-questions.json). Chọn tệp JSON tối đa 100 câu, 200 KiB.

Hệ thống kiểm tra cú pháp, định dạng, giới hạn và quy tắc câu hỏi như form nhập tay: trắc nghiệm đủ A/B/C/D, đáp án đúng A-D, phương án không trống; tự luận có tiêu chí chấm. Không nhận ID, liên kết tài liệu, trạng thái duyệt hay metadata AI trong câu nhập. Văn bản không hỗ trợ bởi database được báo ngay trong bước kiểm tra.

Tệp có lỗi sẽ hiện số thứ tự câu và lỗi cần sửa, tối đa 30 lỗi/toàn tệp và 5 lỗi/câu; chưa tạo câu hỏi nào. Khi hợp lệ, xem trước toàn bộ câu, phương án/đáp án, giải thích hoặc tiêu chí chấm trong vùng cuộn. Các dòng trùng hoàn toàn **trong cùng tệp** được cảnh báo, vẫn có thể nhập thành các câu riêng. Bước kiểm tra không sửa database.

Đánh dấu xác nhận đã kiểm tra rồi bấm “Xác nhận nhập … câu”. Toàn bộ câu mới có trạng thái **chờ duyệt**, không chạy AI và không tự được đưa vào bài kiểm tra. Sau thành công, ngân hàng chuyển sang bộ lọc chờ duyệt để giảng viên kiểm tra, sửa và duyệt bằng các thao tác hiện có. Không sửa, gộp hoặc xóa câu cũ, bài làm hay điểm.

Lần nhập chạy trong một transaction: nếu một câu lỗi hoặc ghi dữ liệu gặp lỗi, không giữ lại một phần câu hỏi. API kiểm tra lại nội dung và quyền sở hữu lúc xác nhận; không chỉ tin kết quả xem trước cũ. Việc chuyển giảng viên được đối chiếu bằng khóa khóa học trong transaction.

## Thử lại sau mất kết nối

Mỗi lần nhập dùng request ID và digest của nội dung đã chuẩn hóa. Gửi lại cùng ID/nội dung trả lại biên nhận và danh sách ID câu đã tạo, không tạo thêm câu. Cùng ID nhưng khác tệp hoặc lớp trả 409. Biên nhận và các câu mới được ghi cùng transaction.

Trình duyệt giữ **mã lần nhập và thời gian**, không giữ nội dung tệp/đáp án, trong sessionStorage của tab, riêng theo tài khoản/lớp/digest. Có thể tải lại trang rồi chọn lại cùng tệp trong 24 giờ để khôi phục mã và đối chiếu lần lưu trước. Nháp/mã được xóa khi đăng xuất hoặc hết phiên; đóng hẳn tab cũng mất sessionStorage. Nếu storage bị chặn, giao diện thông báo giữ trang mở; trong trang hiện tại vẫn giữ mã bằng bộ nhớ.

Sau khi nhận xác nhận thành công, mã trong trình duyệt được xóa. Chọn và xác nhận cùng tệp sau đó là **một lần nhập mới**, có thể tạo thêm bản sao. Đây là cơ chế chống gửi lặp của một lần nhập, không phải tự tìm/gộp câu giống nhau trong lớp. Chỉnh sửa hoặc xóa câu sau khi nhập không thay biên nhận cũ; gửi lại ID cũ không khôi phục câu đã xóa.

## Xuất câu hỏi

Bấm “Xuất tệp”, chọn trạng thái, loại và chủ đề. Trạng thái mặc định theo bộ lọc ngân hàng đang mở. Chủ đề được chọn chính xác, không diễn giải `%` hoặc `_` thành wildcard. Tệp chứa toàn bộ câu phù hợp, tối đa 100 câu và 200 KiB; vượt giới hạn yêu cầu lọc hẹp hơn thay vì trả thiếu câu. Không có câu phù hợp thì báo lỗi rõ ràng.

Tệp có đáp án, giải thích và tiêu chí chấm, chỉ chủ lớp/admin được tải; sinh viên và giảng viên không sở hữu lớp bị từ chối. Phản hồi là attachment JSON, private/no-store. Không xuất user ID, course ID, question ID, document ID, trạng thái duyệt hoặc nguồn AI trong nội dung. Đây là tệp nội dung để tái sử dụng, không phải bản sao lưu đầy đủ lịch sử hoặc nguồn gốc câu hỏi.

Có thể chọn tệp vừa xuất để xem trước và nhập sang lớp khác. Câu đã duyệt cũng trở thành bản nháp khi nhập lại. Thứ tự câu trong ngân hàng/tệp không quyết định thứ tự đề; giảng viên chọn lại khi tạo bài kiểm tra. Chỉ hỗ trợ định dạng JSON bên dưới, chưa hỗ trợ CSV, Excel, Moodle XML hoặc đề Word.

## Định dạng và API

Đối tượng gốc có đúng ba trường: `format: "smart-lms-questions"`, `version: 1`, `questions: [...]`. Mỗi câu có type (`mcq`/`essay`), topic và content; trắc nghiệm cần options A-D và correct_answer; tự luận cần rubric; explanation tùy chọn. Tệp không nhận trường ngoài định dạng. Có thể có UTF-8 BOM ở đầu tệp; nội dung hiển thị dạng văn bản, không chạy HTML hoặc script.

- `POST /api/v1/courses/:id/questions/import/preview`: body là tệp JSON đã parse. Trả `valid`, lỗi theo câu hoặc bank đã chuẩn hóa, digest, tổng số/trắc nghiệm/tự luận và cảnh báo. HTTP 201 là phản hồi bước kiểm tra, không có nghĩa đã tạo câu hỏi.
- `POST /api/v1/courses/:id/questions/import`: `{request_id: UUID, bank: {...}}`. Thành công trả import_id, count, question_ids, replayed. Tệp lỗi trả 400; mã lần nhập xung đột trả 409; vượt dung lượng trả 413. Kiểm tra quyền chủ lớp/admin trên cả hai bước.
- `GET /api/v1/courses/:id/questions/export?status=all&type=all&topic=`: status all/draft/approved, type all/mcq/essay; topic tùy chọn. Phản hồi attachment JSON, không cache.

Migration `QuestionImports1793836800001` thêm bảng biên nhận, không đổi câu hỏi/bài thi/điểm hiện tại. Chạy migration **trước backend mới**, cập nhật frontend cùng đợt. Với backend đã build: `npm run migration:run:prod --prefix backend`, dùng cấu hình database đích. Cài đặt hiện tại chỉ tự migrate khi `RUN_MIGRATIONS=true`. Không có down migration xóa biên nhận; bản backend cũ có thể bỏ qua bảng mới.

## Kiểm tra

- Build backend TypeScript và frontend TypeScript/Vite đạt; `npm test` đạt 44 backend + 50 frontend tests. Bao gồm lỗi theo dòng, metadata không được phép, digest ổn định khi đổi thứ tự khóa, cảnh báo trùng trong tệp, văn bản không hợp lệ, giới hạn dung lượng và mã lần nhập cách ly/TTL/storage bị chặn/xóa khi logout.
- `node scripts/question-transfer.integration.mjs`: 12 kiểm tra SQL trên PGlite riêng, dùng migration thật. Bao gồm bản nháp, biên nhận chống trùng/xung đột, quyền chủ lớp/admin, không lưu một phần khi tệp sai, lỗi giả lập sau INSERT được rollback, lọc chủ đề chính xác, nhập lại tệp xuất và giới hạn số câu xuất.
- `npm run test:integration`: 423 kiểm tra API + database tổng thể đạt. Trường hợp mới kiểm tra quyền đọc đáp án/nhập, preview không ghi, tệp lỗi/metadata bị từ chối, gửi lại không tạo trùng, ID dùng khác lớp bị từ chối, trạng thái draft và xuất/nhập giữa các lớp qua admin.
- Sau bổ sung kiểm tra ký tự văn bản, 9 kiểm tra API tập trung trên bản build cuối xác nhận preview/import từ chối NUL/Unicode lỗi, nhập hợp lệ, gửi lại trả biên nhận cũ và xuất đúng hai bản nháp. Unit và SQL riêng được chạy lại, đều đạt.
- Browser QA tài khoản giảng viên mẫu: tải mẫu; tệp lỗi báo đúng câu 1/2 và chưa thêm câu; xem trước hai loại câu; F5/chọn lại khôi phục mã lần nhập; xác nhận tạo hai bản nháp, F5 vẫn có; xuất theo chủ đề rồi chọn lại xem trước hợp lệ. Viewport 390×844 kiểm tra modal và trang ngân hàng không tràn ngang.
- Ảnh local `.data/ux-question-preview.png`, `.data/ux-question-imported.png`, `.data/ux-question-transfer-mobile.png`; tệp tải kiểm thử trong `.data/transfer-browser-sample.json`, `.data/transfer-browser-export.json`, không commit. Dữ liệu QA là mẫu local, không sửa production. Không thay đổi phần AI hoặc thực thi triển khai AWS.
