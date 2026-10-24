# Triển khai AWS

## Trạng thái và điều kiện

Mã nguồn đã có bản local. Template `deploy/aws-stack.yml` mô tả hạ tầng bằng CloudFormation; chưa tạo stack hay tài nguyên trên tài khoản AWS. Cần xác minh dịch vụ, loại instance và model được tài khoản cho phép, region có ít nhất hai AZ, và giá trước khi tạo stack. Không cam kết toàn bộ hạ tầng miễn phí. [AWS Free Tier FAQ](https://aws.amazon.com/free/free-tier-faqs/), [Pricing Calculator](https://calculator.aws/).

Template tạo EC2 t3.small, RDS db.t3.micro Single-AZ, EIP, hai S3 bucket private, CloudFront OAC, CloudWatch logs/alarms, SNS, Budget và hai IAM Role. RDS được mã hóa, không public, chỉ nhận kết nối từ EC2. Không có NAT Gateway hay ALB. CloudFront dùng HTTPS mặc định; kết nối CloudFront → EC2 dùng HTTP theo phương án tiết kiệm của đặc tả. Nếu cần mã hóa mọi chặng, thêm origin HTTPS với chứng chỉ hợp lệ trước khi đưa dữ liệu thực lên hệ thống.

## 1. Chuẩn bị

1. Bật MFA, dùng danh tính quản trị được cấp quyền thay cho root. Kiểm tra thời hạn credit thực tế trong tài khoản.
2. Chọn region, ví dụ `ap-southeast-1`. Tra managed prefix list `com.amazonaws.global.cloudfront.origin-facing` bằng VPC Console. Prefix list có trọng số55 trong quota Security Group; cần quota đủ. [AWS prefix lists](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/LocationsOfEdgeServers.html).
3. Trong IAM, tạo hoặc dùng OIDC provider `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`. Ghi ARN để truyền vào stack. Không tạo trùng provider đã có.
4. Bật model Bedrock và lấy ARN model/inference profile đúng region. Inference profile liên vùng có thể cần quyền trên các model đích; bổ sung ARN chính xác sau khi xem policy yêu cầu của model. Không cấp `bedrock:*` toàn tài khoản.
5. Tạo chuỗi bí mật origin chỉ gồm chữ/số, ít nhất40 ký tự. Truyền qua Console field NoEcho, không đưa lên Git hoặc tham số command lưu lịch sử.

## 2. Tạo stack

Upload `deploy/aws-stack.yml` vào CloudFormation Console, điền các parameters. Xem change set và ước tính giá rồi mới Execute. Cần chấp nhận tạo IAM resources. Giữ tên stack ngắn để tên CloudFront Function không vượt giới hạn64 ký tự.

Outputs gồm URL, bucket frontend/tài liệu, EC2 ID, RDS endpoint/secret ARN, CloudFront ID, deploy role ARN, log group. Xác nhận email SNS để nhận alarm.

EIP giữ origin ổn định khi stop/start EC2. CloudFront origin lấy public DNS của instance sau khi gắn EIP. Nếu thay EIP, kiểm tra lại origin trong Console.

## 3. Khởi tạo database và cấu hình runtime

EC2 UserData cài Docker, Compose, tải CA RDS và tạo `/opt/smart-lms/shared`. Dùng Systems Manager Session Manager vào instance; không cần mở cổng22. Kiểm tra `/var/log/cloud-init-output.log` nếu bước cài đặt thất bại.

Tải mã nguồn lên EC2 bằng artifact CI hoặc sao chép source qua kênh đã được cấp quyền. Giữ `.env` ngoài release tại `/opt/smart-lms/shared/.env`, quyền600, thư mục shared quyền700. Dùng `deploy/.env.aws.example` làm mẫu. Không dán secrets vào PR, ảnh chụp hoặc log Actions.

Lấy mật khẩu master RDS từ secret bằng danh tính quản trị. Từ EC2, kết nối với CA bundle và `sslmode=verify-full`, tạo extension `vector`, rồi tạo user ứng dụng riêng `lms_user`. Schema mới cần migration bằng role có quyền DDL; sau migration, cấp user runtime quyền đọc/ghi trên bảng và khóa schema. Tài khoản runtime không cần quyền quản trị RDS hoặc tạo extension. Hướng dẫn cấp quyền mẫu, chạy trong database `lms`:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
-- Tạo mật khẩu bằng công cụ quản trị, không lưu literal trong source.
-- CREATE ROLE lms_user LOGIN PASSWORD '<secret nhập riêng>';
GRANT CONNECT ON DATABASE lms TO lms_user;
GRANT USAGE ON SCHEMA public TO lms_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lms_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lms_user;
```

Để đơn giản cho mini project, có thể dùng một role ứng dụng sở hữu schema để chạy migration; đây là quyền rộng hơn runtime tối thiểu và cần nêu trong báo cáo. Pipeline hiện chạy migration bằng `DATABASE_URL`, do đó phải cấp DDL cho role đó hoặc chạy migration riêng bằng role triển khai trước workflow và chỉnh bước release tương ứng. Không đưa master password vào container chạy API.

Điền `DATABASE_URL` có mật khẩu URL-encode, `DB_SSL=true`, CA path `/certs/global-bundle.pem`, `JWT_SECRET`, tên bucket và model IDs. `ORIGIN_SECRET` phải đúng parameter CloudFront. `BACKEND_LOG_GROUP` dùng output stack. Không có AWS access key trong env: SDK và Docker awslogs dùng EC2 Instance Profile.

RDS TLS phải xác minh CA, không dùng `rejectUnauthorized:false`. [AWS RDS SSL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html).

## 4. Deploy lần đầu / CI/CD

Workflow nằm tại root repository `smart-lms`: `.github/workflows/smart-lms.yml`. Các working-directory dùng `backend` và `frontend`. Nếu chuyển vào monorepo, cập nhật các đường dẫn theo vị trí dự án.

Push/PR chạy build, unit test và integration bằng PostgreSQL container. Deployment chỉ chạy khi chọn Actions → Smart LMS → Run workflow trên main, bật `deploy`. OIDC trust chỉ cho phép repo và nhánh main đã cấu hình trong stack.

Tạo repository variables:

| Variable | Giá trị |
|---|---|
| AWS_REGION | Region triển khai |
| LMS_DEPLOY_ROLE_ARN | Output DeployRoleArn |
| LMS_WEB_BUCKET | Output WebBucket |
| LMS_DOCS_BUCKET | Output DocsBucket |
| LMS_INSTANCE_ID | Output InstanceId |
| LMS_CF_ID | Output DistributionId |

Workflow upload backend/deploy source vào prefix private `deploy-artifacts/` trong bucket tài liệu, gửi SSM command để giải nén release theo commit SHA, build image, chạy migration và đợi health check. Chỉ sau đó đồng bộ frontend lên S3 và invalidation CloudFront. Source artifact không nằm trong bucket frontend.

Trước lần chạy đầu, file shared `.env` và CA phải sẵn sàng. Runtime không tự seed tài khoản demo. Nếu cần seed để trình bày trên môi trường kín, bật `SEED_DEMO=true` riêng cho lệnh seed, sau đó gỡ tài khoản mẫu trước khi mở công khai.

## 5. Kiểm tra và giám sát

- Gọi `/api/v1/health` qua CloudFront, kiểm tra JSON và HTTP200.
- Đăng nhập, upload tài liệu, chờ ready, tạo quiz job và xem kết quả.
- Kiểm tra API thiếu token trả401; không được biến thành index.html/HTTP200. Function rewrite SPA chỉ gắn vào behavior S3.
- Kiểm tra EC2 không mở SSH; RDS không public; S3 bật Block Public Access.
- Trong CloudWatch, xem log group backend có request_id, latency và status. CPU EC2 và dung lượng RDS có alarm SNS; xác nhận email subscription.
- Template tạo dashboard với EC2 CPU, RDS connections/free storage và CloudFront requests/5xx; có alarm EC2 StatusCheckFailed. CloudFront metrics ở `us-east-1`; RAM/disk EC2 cần cài CloudWatch Agent bổ sung. Chưa có số liệu hoặc ảnh dashboard thực tế trong source.
- Chạy k6 với `scripts/loadtest.js` chỉ sau khi hiểu rate limit và ngân sách; không thử tải endpoint LLM. Không dùng PGlite để báo cáo hiệu năng RDS.

## 6. Rollback, backup và dọn tài nguyên

Giữ release trước trong `/opt/smart-lms/releases/<sha>`. Nếu health check lỗi, xem SSM output/logs, chạy `bash <previous-release>/deploy/release.sh` để build/restart phiên bản trước. Chỉ rollback ứng dụng khi schema tương thích; migration phá tương thích cần phục hồi backup đã kiểm chứng. `current` chỉ chuyển sang release mới sau khi healthy.

Sao lưu RDS tự động7 ngày. Dùng `pg_dump` và xuất S3 trước ngày hết Free Plan; thử phục hồi ở database thử nghiệm. Không lưu dump hoặc secret vào repository.

RDS tự bật lại sau7 ngày stop; storage/backup/EIP vẫn có thể phát sinh phí khi dừng máy. [AWS RDS stop](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html). Budget trong template gửi cảnh báo, không tự chặn mọi chi phí.

Khi kết thúc: xuất dữ liệu, tắt deletion protection RDS sau khi quyết định giữ backup; xóa stack theo quy trình AWS. Template giữ S3 và snapshot RDS để tránh mất dữ liệu, nên phải kiểm tra và dọn chúng riêng nếu muốn ngừng toàn bộ chi phí. Kiểm tra lại EIP, EBS, snapshots, S3 versions, log groups và Billing.
