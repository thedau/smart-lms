# Nghiệm thu luồng sử dụng — 12/11/2026

Đã nghiệm thu tự động qua trình duyệt với vai trò giảng viên và hai sinh viên, trên database riêng có dữ liệu học tập đại diện. Tài khoản và nội dung do bộ kiểm thử tạo, không phải thông tin người thật. Đây là bằng chứng kiểm thử ứng dụng; chưa có ký xác nhận của giảng viên/sinh viên thật hoặc nghiệm thu trên hệ thống vận hành.

| Mã | Thao tác được kiểm tra | Kết quả cục bộ |
|---|---|---|
| UA01 | Giảng viên tạo lớp riêng bằng giao diện | Đạt |
| UA02 | Thêm bài giảng, tải TXT và đợi xử lý sẵn sàng | Đạt |
| UA03 | Sinh viên ngoài lớp không thấy lớp trong danh mục, không mở được liên kết riêng | Đạt |
| UA04 | Giảng viên tạo mã, hai sinh viên tham gia qua giao diện | Đạt |
| UA05 | Sinh viên đọc bài và đánh dấu hoàn thành | Đạt |
| UA06 | Ghi chú của sinh viên thứ nhất không xuất hiện với sinh viên thứ hai | Đạt |
| UA07 | Tạo đề nháp, công bố và tìm nội dung học | Đạt |
| UA08 | Làm tự luận, kiểm tra lưu, tải lại, tiếp tục và nộp | Đạt |
| UA09 | Giảng viên chấm, sửa điểm kèm lý do và xem lịch sử; sinh viên xem kết quả | Đạt |
| UA10 | Lưu trữ/khôi phục lớp và giữ kết quả đã chấm | Đạt |
| UA11 | Đăng xuất mọi thiết bị thu hồi phiên ở trình duyệt khác | Đạt |
| UA12 | Điều hướng mobile, trang tài khoản và thông báo email chưa được bật | Đạt |

CI cũng đạt ba hành trình trên Linux: [run 43155151073](https://github.com/thedau/smart-lms/actions/runs/43155151073).

Ba hành trình tương ứng nằm tại `tests/ui/acceptance.spec.ts` và `tests/ui/learning.spec.ts`. Trước khi chạy, build backend rồi cài trình duyệt kiểm thử. Runtime tự tạo dữ liệu tạm trên cổng 3011/5175; không dùng database đang học.

```sh
npm run build
npx playwright install chromium
npm run test:ui
```

Windows có thể đặt `UI_TEST_BROWSER_CHANNEL=msedge` để dùng Edge đã có. Không đặt `UI_TEST_URL` vào hệ thống vận hành: bộ này tạo tài khoản/lớp và thay đổi dữ liệu thử.

## Phiên nghiệm thu cùng người dùng thật

Khi tiếp tục phần môi trường thật, chuẩn bị dữ liệu đã ẩn danh và tài khoản riêng cho từng vai trò. Người dùng thực hiện UA01–UA12, ghi lỗi và tự xác nhận kết quả. Không dùng email/mật khẩu thật trong ảnh hoặc log chia sẻ.

Mỗi biên bản cần: ngày, địa chỉ môi trường, vai trò, mã tình huống, kết quả mong đợi/thực tế, bằng chứng đã che thông tin cá nhân, lỗi còn lại và người xác nhận. Chỉ đánh dấu nghiệm thu bởi người dùng sau khi có kết quả thực tế; không chuyển kết quả tự động thành ký xác nhận.

Theo yêu cầu hiện tại, email thật, truy cập máy chủ vận hành và nơi lưu bản sao đang tạm gác. Các kiểm tra này chưa được thay thế bằng việc tạo tài liệu hoặc chạy database thử.

## Nghiệm thu sáu luồng giảng dạy — 12/11/2026

Bổ sung `tests/ui/teaching.spec.ts`: giao bài tập, lưu văn bản/tệp, nộp lại, giữ bản đang soạn riêng khi giảng viên chấm, gửi và chấp nhận yêu cầu xem lại điểm, tổng kết theo trọng số, hỏi đáp theo bài giảng, ghim/đánh dấu giải đáp, đọc thông báo và công bố điểm thủ công. Kiểm tra cả màn hình điện thoại. Ba hành trình trước và hành trình mới đều đã đạt cục bộ; đây là dữ liệu thử, không thay thế nghiệm thu của người dùng thật.

Kiểm tra quyền/lịch sử/nâng cấp và gửi đồng thời nằm trong `scripts/teaching.integration.mjs` và `scripts/teaching-api.integration.mjs`. Quy trình sử dụng và giới hạn tại [teaching-workflows.md](teaching-workflows.md); bằng chứng CI được ghi trong [verification.md](verification.md).

CI của bản `cf2316c` đã đạt cả bốn hành trình: [kết quả kiểm chứng](https://github.com/thedau/smart-lms/actions/runs/43202422323). Không thực thi triển khai.

## Nghiệm thu quy trình lớp học — 12/11/2026

Hai kịch bản tại `tests/ui/workflows.spec.ts` kiểm tra Việc cần làm → lịch bài tập → chấm theo tiêu chí; và gia hạn riêng → nộp bài → lọc danh sách → tải ZIP → dùng nhận xét mẫu → sao chép lớp riêng/nháp. Màn hình điện thoại được kiểm tra tràn ngang. Các kịch bản cũ tiếp tục kiểm tra lớp riêng, bảo mật phiên, bài thi, công bố điểm và phúc khảo. Bộ kiểm thử giữ nguyên giới hạn API thực và chờ cửa sổ hạn mức khi cần. Xem [verification.md](verification.md) để lấy kết quả bản cuối.

CI bản `794ff0e` đã đạt cả sáu hành trình trong một lượt, bao gồm hai hành trình mới: [kết quả](https://github.com/thedau/smart-lms/actions/runs/43211210932). Chưa thay thế nghiệm thu của giảng viên/sinh viên thật và chưa triển khai.
