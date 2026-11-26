# Soạn và tái sử dụng bài kiểm tra — đợt 10, ngày 05/11/2026

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Trình soạn đề

Trong tab “Bài kiểm tra”, chủ lớp/admin bấm “Tạo bài kiểm tra”. Form mới dùng cơ chế nháp như bài giảng/câu hỏi: giữ tên, thời lượng, lịch, danh sách câu theo thứ tự, điểm từng câu và mã lần tạo. Có tìm nội dung/chủ đề và lọc trắc nghiệm/tự luận trong các câu đã duyệt.

Chọn tối đa 100 câu; mỗi câu có điểm lớn hơn 0, tối đa 100. Mũi tên lên/xuống đổi thứ tự mà giữ điểm của câu tương ứng; có bỏ từng câu. Điểm có thể có phần thập phân. Thời lượng từ 1 đến 240 phút, giờ đóng sau giờ mở; thời gian làm thực tế vẫn bị giới hạn bởi giờ đóng. Múi giờ trình duyệt được ghi ngay dưới các ô thời gian.

“Xem trước đề” hiển thị thứ tự, điểm, nội dung, phương án/đáp án đúng hoặc tiêu chí chấm từ ngân hàng hiện tại. Đây là màn hình giảng viên; API quản lý từ chối sinh viên và giảng viên không sở hữu lớp. Người học tiếp tục nhận đề không có đáp án/rubric trước khi nộp qua luồng làm bài hiện có.

Đóng form đã sửa có lựa chọn tiếp tục nhập, giữ nháp và đóng, hoặc bỏ thay đổi. Nháp nằm trong sessionStorage của tab, riêng theo tài khoản/lớp/chế độ tạo-sửa-sao chép/đề nguồn, tối đa 24 giờ. Nháp được xóa sau lưu thành công, bỏ thay đổi, đăng xuất hoặc hết phiên. Nếu storage bị chặn, giao diện yêu cầu giữ trang mở. Nháp không đồng bộ thiết bị.

## Sửa cấu hình đề

Nút “Chỉnh sửa đề” chỉ dành cho bài chưa có **bất kỳ lượt làm nào**, kể cả bài đã mở hoặc đã đóng nhưng chưa ai bắt đầu. Có thể sửa tên, lịch, thời lượng, câu được chọn, điểm và thứ tự; giữ nguyên exam ID. Lưu mới làm lịch tổng hợp và danh sách bài kiểm tra cập nhật theo cấu hình mới ở lần tải tiếp theo.

Mỗi đề có revision. Lưu cần revision đã xem; bản sửa từ tab cũ bị từ chối 409, không ghi đè. Đóng rồi tải lại form để dùng dữ liệu hiện tại; nháp sửa có bản gốc/revision cũ không tự áp lên bản mới. Khi hai tab thao tác hoặc có người học bắt đầu trong lúc giảng viên đang sửa, máy chủ kiểm tra lại trạng thái trong transaction, không chỉ dựa vào nút bị vô hiệu trên giao diện.

Luồng sửa và bắt đầu bài dùng chung khóa dòng exam. Nếu bắt đầu thành công trước, sửa bị từ chối; nếu thay lịch thành công trước, lượt bắt đầu phải tuân theo lịch mới. Không chỉnh ngược thời hạn hoặc bản đề đã chốt của một bài làm hiện có. Có lượt làm ở trạng thái bất kỳ đều khóa sửa cấu hình, kể cả đang làm, chờ chấm hoặc đã chấm.

Khóa này áp dụng cho **cấu hình đề**. Câu hỏi vẫn được liên kết với ngân hàng hiện tại như trước; sửa ngân hàng có thể đổi nội dung dành cho lượt bắt đầu sau đó. Mỗi bài làm chụp nội dung khi sinh viên bắt đầu, nên bản đề/đáp án/điểm tối đa và thời hạn đã lưu của lượt cũ được giữ. Trình xem trước không phải bản đề chụp của một sinh viên cụ thể.

## Tạo bản sao

“Tạo bản sao” dùng được cả khi đề nguồn đã có lượt làm. Form gợi ý tên mới, giữ thời lượng, câu và điểm/thứ tự; **để trống giờ mở/đóng** để giảng viên chọn lịch mới trước khi lưu. Bản sao tạo exam ID mới trong cùng lớp, không mang bài làm, điểm hoặc thông tin người học từ đề nguồn.

Nội dung câu lấy từ ngân hàng hiện tại, không lấy snapshot của bài làm cũ; không nhân bản câu hỏi thành bản ghi ngân hàng mới. Nếu một câu đã bị gỡ hoặc không còn được duyệt, form chỉ rõ cần thay câu trước khi lưu. Máy chủ kiểm tra tất cả câu thuộc đúng lớp và đã duyệt ở thời điểm lưu, không giữ một phần đề nếu có lỗi.

Không tự công bố theo trạng thái nháp mới: như quy trình hiện có, đề đã lưu xuất hiện trong lớp với lịch bạn đặt. Cần xem lại lịch trước khi bấm lưu. Đợt này chưa thêm xóa đề, nhiều lượt làm cho cùng bài hoặc đóng băng toàn bộ ngân hàng tại lúc tạo đề.

## Gửi lại sau mất phản hồi

Tạo mới và tạo bản sao từ giao diện luôn có request_id UUID giữ cùng nháp. Máy chủ lưu digest của tên/lịch/thời lượng/danh sách câu và điểm theo thứ tự. Gửi lại cùng tài khoản/mã/nội dung trả lại exam ID đã tạo, không thêm đề. Cùng mã nhưng đổi nội dung hoặc lớp trả 409 để kiểm tra lần tạo trước.

Tạo đề, danh sách câu và thông tin đối chiếu chạy cùng transaction: lỗi giữa chừng hoàn tác toàn bộ; có thể thử lại cùng lần tạo sau rollback. Sửa cấu hình sau khi tạo không thay digest lần tạo cũ; gửi lại lần tạo ban đầu trả exam hiện có, không khôi phục dữ liệu cũ. Nếu mất phản hồi rồi sửa nháp trước khi thử lại, có thể nhận xung đột; kiểm tra danh sách trước khi tạo lần khác.

API cũ không gửi request_id vẫn tạo đề bình thường, nhưng không có bảo đảm chống tạo lặp này. Mã/digest/người tạo chỉ dùng nội bộ, không trả trong danh sách đề, phản hồi tạo/sửa hay payload quản lý. Sinh viên không nhận thông tin lượt làm của người khác từ cờ quản lý.

## API và migration

- `POST /api/v1/courses/:id/exams`: payload tên/thời lượng/lịch/questions như trước, thêm request_id UUID tùy chọn. Giao diện mới luôn gửi mã khi tạo/sao chép.
- `GET /api/v1/exams/:id/manage`: chỉ chủ lớp/admin, trả exam an toàn với revision/has_submissions và danh sách câu hiện tại theo thứ tự, gồm đáp án/rubric để soạn đề.
- `PATCH /api/v1/exams/:id`: nhận toàn bộ cấu hình như khi tạo và expected_revision bắt buộc. Xung đột revision, câu không còn hợp lệ hoặc đã có lượt làm trả 409. Quyền sở hữu được kiểm tra lại trong transaction có khóa course/exam.

Migration `ExamAuthoring1793836800002` thêm revision mặc định 0 và metadata đối chiếu lần tạo trên exams, cùng unique index theo người tạo/request ID. Đề cũ giữ cấu hình, câu, bài làm và điểm; metadata lần tạo cũ để trống. Chạy migration **trước backend mới**, cập nhật frontend cùng đợt: `npm run migration:run:prod --prefix backend` với cấu hình database đích. Migration không reset dữ liệu; API chỉ tự chạy migration khi bật `RUN_MIGRATIONS=true`.

## Kiểm tra

- Build backend TypeScript và frontend TypeScript/Vite đạt. `npm test`: 48 backend + 57 frontend tests đạt, gồm digest theo thời điểm UTC/thứ tự/điểm, giới hạn đề, thứ tự giữ điểm, nhập điểm tạm 0 bị chặn lúc lưu, chuyển giờ địa phương giữ milliseconds, nháp giữ request ID và phát hiện revision cũ/cách ly tài khoản.
- `node scripts/exam-authoring.integration.mjs`: 14 kiểm tra trên PGlite riêng bằng migration thật, gồm đề cũ, tạo/gửi lại/xung đột, quyền, sửa phiên bản, câu ngừng duyệt, rollback khi thay câu/tạo mới, khóa sau có lượt làm và giữ snapshot/deadline, bản sao không mang bài làm, tương thích tạo cũ không request ID.
- `npm run test:integration`: 502 kiểm tra API + database tổng thể đạt, gồm quyền sinh viên/giảng viên khác/admin, payload không lộ metadata, gửi lại không tạo trùng, sửa/revision cũ, câu ngừng duyệt, đề đã bắt đầu bị khóa và bản sao tách biệt. Hai request sửa lịch và bắt đầu đồng thời chỉ có một thành công, request còn lại 409. Suite giữ giới hạn yêu cầu bình thường, dành đủ khoảng cho kịch bản hạn ngắn cuối suite.
- Browser QA: đề mẫu có lượt làm bị vô hiệu nút sửa; tạo bản sao, chọn thêm MCQ, sửa 2,5 điểm và đưa lên đầu; giữ nháp/đóng/F5/mở lại giữ lịch, điểm, thứ tự; xem trước hai loại câu/đáp án/rubric và lưu 12,5 điểm. Sửa bản mới thành 45 phút/13 điểm/đóng 11:30; F5 và lịch tổng hợp giữ đúng thay đổi. Viewport 390×844 không tràn ngang.
- Ảnh local `.data/ux-exam-authoring-preview.png`, `.data/ux-exam-authoring-mobile.png`, `.data/ux-exam-authoring-saved.png`, không commit. Chỉ dùng dữ liệu mẫu local; chưa kiểm thử tải/triển khai production, không gọi model thật hoặc thực thi triển khai AWS. Giữ nguyên phần AI.
