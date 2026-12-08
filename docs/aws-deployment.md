# Hướng dẫn Triển khai & Vận hành Smart LMS trên AWS

Tài liệu này mô tả chi tiết phương án triển khai thực tế của **Smart LMS** tại vùng đã chọn **Asia Pacific (Sydney) — `ap-southeast-2`** bằng kịch bản [`deploy/aws-apigw-stack.yml`](../deploy/aws-apigw-stack.yml).

> Để xem hướng dẫn từng bước từ lúc đăng nhập AWS CLI đến khi chạy kiểm thử hoàn tất cho người mới bắt đầu, xem mục **4. Hướng dẫn triển khai lên AWS từ A–Z** trong [`README.md`](../README.md#4-hướng-dẫn-triển-khai-lên-aws-từ-az-dễ-hiểu-cho-người-mới).

---

## 1. Tổng quan kiến trúc triển khai thực tế

```mermaid
flowchart LR
  Browser["Trình duyệt"] -->|"HTTPS (TLS)"| APIGW["Amazon API Gateway\n(HTTP API)"]
  APIGW -->|"VPC Link + X-Lms-Origin"| Proxy["Nginx trên EC2\n(10.42.1.0/24)"]
  Proxy -->|"Tệp tĩnh"| WebLocal["/var/www/smart-lms/current"]
  Proxy -->|"127.0.0.1:3000"| API["NestJS API & Workers\n(systemd)"]
  API -->|"TLS verify-full"| DB["RDS PostgreSQL 17.11\n(Private Subnets)"]
  API -->|"IAM Role / Presigned URL"| Docs["S3 DocsBucket & WebBucket\n(Private + AES256)"]
```

### Lựa chọn kiến trúc & lý do kỹ thuật

1. **Cổng HTTPS không cần tên miền (`Amazon API Gateway HTTP API` + `VPC Link` + `AWS Cloud Map`):**
   - Trên gói **AWS Free Plan**, việc tạo phân phối `Amazon CloudFront` mới có thể bị chặn mã `403` yêu cầu gửi phiếu xác minh thủ công tới AWS Support.
   - Sử dụng **API Gateway HTTP API** ngay tại vùng `ap-southeast-2` cung cấp sẵn đường dẫn HTTPS hợp lệ (`https://<api-id>.execute-api.ap-southeast-2.amazonaws.com`) và kết nối trực tiếp vào IP nội bộ của EC2 thông qua **VPC Link** đặt trong hai dải mạng riêng (`PrivateA`, `PrivateB`).
   - Nếu Project AWS của bạn đã mở khóa CloudFront và muốn tách riêng CDN toàn cầu, kho mã nguồn vẫn lưu giữ kịch bản tham khảo [`deploy/aws-stack.yml`](../deploy/aws-stack.yml).
2. **Bảo vệ máy chủ theo chiều sâu (`Security Group Chaining` + `Origin Secret`):**
   - Nhóm bảo mật của máy chủ ứng dụng (`AppSG`) **chỉ mở duy nhất cổng TCP 80** cho nhóm bảo mật của VPC Link (`VpcLinkSG`), đóng hoàn toàn cổng SSH (`22`) và cổng Node.js (`3000`).
   - API Gateway tự động ghi đè tiêu đề `X-Lms-Origin` bằng chuỗi ngẫu nhiên 64 ký tự từ **AWS Secrets Manager** (`OriginSecretValue`). Nginx từ chối bằng mã `403` đối với mọi yêu cầu thiếu hoặc sai khóa này.
   - Nhóm bảo mật cơ sở dữ liệu (`DbSG`) chỉ mở cổng `5432` cho `AppSG`; RDS đặt `PubliclyAccessible: false`.
3. **Tối ưu chi phí mạng:**
   - Máy chủ EC2 được gắn Elastic IP trong `PublicSubnet` chỉ để phục vụ đường ra (`Outbound`) tải gói cập nhật hệ điều hành, chứng chỉ CA của RDS và kết nối kênh điều khiển **AWS Systems Manager (SSM)**, giúp tiết kiệm chi phí thuê NAT Gateway (~32 USD/tháng) mà vẫn giữ kín hoàn toàn chiều kết nối vào (`Inbound`).

---

## 2. Danh mục 41 tài nguyên trong `deploy/aws-apigw-stack.yml`

| Nhóm chức năng | Tài nguyên khởi tạo | Ghi chú cấu hình chính |
| :--- | :--- | :--- |
| **Mạng & Định tuyến** | `Vpc` (`10.42.0.0/16`), `PublicSubnet`, `PrivateA`, `PrivateB`, `Gateway`, `GatewayLink`, `PublicRoutes`, `InternetRoute`, `PublicRouteLink`, `Address`, `AddressLink` | Trải trên 2 Availability Zones tại `ap-southeast-2`. |
| **Tường lửa nội bộ** | `VpcLinkSG`, `AppSG`, `DbSG` | Bắc cầu một chiều: `VpcLinkSG -> AppSG:80 -> DbSG:5432`. |
| **Cổng HTTPS & Khám phá dịch vụ** | `HttpApi`, `DefaultStage`, `DefaultRoute`, `ApiIntegration`, `ApiVpcLink`, `ServiceNamespace`, `OriginService`, `OriginInstance` | Định tuyến `$default` qua VPC Link tới Nginx trên EC2. |
| **Máy chủ ứng dụng & Quyền IAM** | `Instance` (`t3.small`, AL2023, EBS `gp3` 20 GB mã hóa), `AppRole`, `InstanceProfile` | `UserData` tự tạo 2 GB Swap, cài Node.js 22, Nginx, CloudWatch Agent và tải CA RDS; bắt buộc `IMDSv2`. |
| **Cơ sở dữ liệu & Bí mật** | `Database` (PostgreSQL `17.11`, `db.t3.micro`, 20 GB `gp3`), `DbSubnets`, `OriginSecretValue` | Mã hóa lưu trữ, bật `DeletionProtection`, mật khẩu gốc quản lý qua Secrets Manager. Tham số `RdsBackupRetentionDays=1` cho gói Free (`7+` cho gói Paid). |
| **Lưu trữ đối tượng S3** | `DocsBucket`, `DocsPolicy`, `WebBucket`, `WebPolicy` | Bật đủ 4 cờ `BlockPublicAccess`, mã hóa `AES256`, `Versioning` và bắt buộc `aws:SecureTransport`. |
| **Giám sát & Ngân sách** | `Logs` (`/smart-lms/backend`, lưu 14 ngày), `Dashboard`, `AlertTopic` (SNS), `Budget` (15 USD/tháng, cảnh báo ở ngưỡng 80%), 5 CloudWatch Alarms (`CpuAlarm`, `MemoryAlarm`, `HostDiskAlarm`, `DiskAlarm`, `StatusAlarm`) | Theo dõi toàn diện CPU, RAM, ổ đĩa EC2, dung lượng trống RDS và lỗi phần cứng máy ảo. |

---

## 3. Quy tắc kiểm tra cấu hình Runtime (`dist/check-config.js`)

Khi chạy [`deploy/release.sh`](../deploy/release.sh) với `DEPLOYMENT_TARGET=aws`, bộ kiểm tra cấu hình [`backend/src/aws-profile.ts`](../backend/src/aws-profile.ts) bắt buộc các điều kiện an toàn sau trước khi cho phép khởi động dịch vụ hoặc chạy migration:

- `NODE_ENV=production`, `AWS_REGION=ap-southeast-2`, `HOST=127.0.0.1`, `PORT=3000`, `TRUST_PROXY=1`.
- `RUN_MIGRATIONS=false`, `SEED_DEMO=false`, `ENABLE_SWAGGER=false` (migration chỉ chạy có kiểm soát trong bước phát hành, không tự chạy lúc mở tiến trình web và không tạo tài khoản mẫu).
- `STORAGE_PROVIDER=s3`, `S3_DOCS_BUCKET` là tên bucket thật, không chứa giá trị giữ chỗ (`REPLACE...`).
- `DATABASE_URL` trỏ tới endpoint `.ap-southeast-2.rds.amazonaws.com`, dùng tài khoản ứng dụng riêng (`lms_app`), **không gắn tham số `?sslmode=...` trên chuỗi URL** mà cấu hình tách biệt qua `DB_SSL=true` và `DB_SSL_CA=/opt/smart-lms/shared/certs/global-bundle.pem`.
- `ORIGIN_SECRET` gồm đúng 64 ký tự chữ/số khớp với `OriginSecretArn` trong Secrets Manager.
- `PUBLIC_APP_URL` là địa chỉ HTTPS chính xác của cổng API Gateway (ví dụ `https://bm9xnemly9.execute-api.ap-southeast-2.amazonaws.com`), không có dấu `/` hoặc đường dẫn phụ ở cuối.

---

## 4. Vận hành, kiểm tra nhật ký & sao lưu

Trên máy chủ EC2 (thông qua **Systems Manager → Session Manager**):

```bash
# Kiểm tra trạng thái các dịch vụ nền:
sudo systemctl status smart-lms nginx amazon-cloudwatch-agent smart-lms-logrotate.timer

# Xem nhật ký ứng dụng và vòng đời dịch vụ:
sudo tail -n 80 /var/log/smart-lms/backend.log
sudo journalctl -u smart-lms -n 80 --no-pager
```

- **Xoay vòng nhật ký:** `smart-lms-logrotate.timer` kiểm tra mỗi giờ, giữ 7 bản xoay vòng trên ổ đĩa, đồng thời `amazon-cloudwatch-agent` đẩy `backend.log`, `nginx/access.log` và `nginx/error.log` lên nhóm `/smart-lms/backend` cùng 2 chỉ số tùy chỉnh (`mem_used_percent`, `disk_used_percent`) trong namespace `SmartLMS`.
- **Cập nhật phiên bản mới:** Thực hiện lại Bước 4 và Bước 5 trong `README.md` với mã commit Git mới. Kịch bản `release.sh` giữ nguyên các phiên bản trước trong `/opt/smart-lms/releases/<sha>` và tự động khôi phục liên kết `/opt/smart-lms/current` cùng cấu hình Nginx/systemd nếu quá trình kiểm tra sức khỏe `/api/v1/health` của bản mới không đạt.
