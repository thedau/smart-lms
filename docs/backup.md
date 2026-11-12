# Sao lưu và diễn tập khôi phục

Công cụ `scripts/backup.mjs` dùng `pg_dump`/`pg_restore`, tệp tài liệu local và manifest SHA-256. Công cụ không sao chép cấu hình thật, khóa JWT hoặc credentials. Bản sao có thông tin người dùng và password hash: lưu ở nơi riêng, mã hóa khi lưu/chuyển và giới hạn người đọc. SHA-256 phát hiện hỏng tệp; chỉ phục hồi bản sao từ nguồn tin cậy.

## Tạo bản sao

1. Dừng ghi ở tất cả API/worker, kể cả tiến trình gửi email và tác vụ tài liệu. Đây là điều kiện để database và tệp cùng thời điểm; công cụ không tự dừng ứng dụng.
2. Cung cấp `DATABASE_URL` qua môi trường riêng. `PG_BIN` tùy chọn trỏ tới thư mục công cụ PostgreSQL; phiên bản `pg_dump` phải hỗ trợ phiên bản máy chủ.
3. Chọn thư mục backup mới, nằm ngoài thư mục uploads.

```sh
node scripts/backup.mjs create /private/backups/lms-20261112 /path/to/uploads --maintenance
```

`--maintenance` xác nhận đã dừng ghi; không tự thực hiện việc đó. Thư mục đã tồn tại bị từ chối. Công cụ không nhận symlink trong tài liệu. Không commit backup, dump hoặc manifest chứa dữ liệu thật.

## Phục hồi an toàn

Tạo database mới/trống trên PostgreSQL có pgvector và một thư mục uploads trống. Trỏ `DATABASE_URL` sang database mới, kiểm tra lần nữa rồi chạy:

```sh
node scripts/backup.mjs restore /private/backups/lms-20261112 /path/to/new-uploads
```

Công cụ kiểm tra checksum, đường dẫn và tệp trước khi phục hồi. Nó từ chối database có bảng hoặc thư mục uploads có dữ liệu. `pg_restore` chạy một transaction và dừng khi lỗi. Sao chép tệp thực hiện sau transaction database; nếu phần tệp lỗi, bỏ môi trường phục hồi mới đó và làm lại từ đầu. Không trỏ API vào bản phục hồi dở dang.

Đối chiếu số lượng/bản ghi ở các bảng, nội dung đề đã chốt, điểm và lịch sử sửa điểm, ghi chú, quyền lớp và byte tài liệu. Chạy migration cần thiết, kiểm tra đăng nhập, tải tài liệu và một bài kiểm tra bằng dữ liệu tổng hợp. Chỉ chuyển traffic sau khi đối soát đạt. Không xóa nguồn trong lần khôi phục đầu tiên.

Backup local chỉ bao gồm tệp dưới `UPLOAD_DIR`. Với storage ngoài máy chủ, phải sao lưu các object/version của provider riêng và đối chiếu `storage_key`; lệnh này không bảo vệ các object từ xa.

Giữ cấu hình JWT/SMTP an toàn ngoài backup. Hàng đợi email chưa gửi được mã hóa bằng khóa dẫn xuất từ JWT secret; khi đổi secret, các thư cũ không giải mã được. Thông thường nên thu hồi phiên và yêu cầu liên kết khôi phục mới sau một lần phục hồi thật.

## Diễn tập tự động

```sh
node scripts/backup.integration.mjs
```

Cần `BACKUP_TEST_ADMIN_URL` (hoặc `DATABASE_URL`) trỏ tới PostgreSQL kiểm thử có quyền tạo database. Script tạo hai database tên ngẫu nhiên riêng, nâng schema, thêm tài liệu/điểm/ghi chú tổng hợp, sao lưu và phục hồi, đối chiếu mọi bảng/tệp, thử dữ liệu bị sửa và chặn ghi đè. Hai database do script tạo được xóa khi kết thúc; database cấu hình không bị phục hồi hoặc xóa.

Đã diễn tập PostgreSQL 18 riêng trên máy: 26 bảng và byte tài liệu khớp. Máy đó chưa có pgvector, nên riêng trường embedding của fixture dùng `real[]`; kết quả này không xác minh index/vector production. CI dùng PostgreSQL 17 có extension thật, không cho phép bỏ qua pgvector; đã đạt 31 kiểm tra, đối chiếu 26 bảng cùng vector và tài liệu trong [run 43152077044](https://github.com/thedau/smart-lms/actions/runs/43152077044). Xem kết quả CI và [verification.md](verification.md) trước khi coi bản phát hành đã được kiểm chứng đầy đủ.
