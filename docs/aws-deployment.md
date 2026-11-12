# Triển khai AWS

Đây là phương án production chính. Chuyển dữ liệu từ Neon/Supabase/Gemini theo [aws-migration.md](aws-migration.md) trước khi đổi traffic. Profile `DEPLOYMENT_TARGET=aws` yêu cầu RDS TLS, S3, Bedrock và chặn seed demo; release chạy `config:check` trước migration.

## Trạng thái và điều kiện

Đã tạo change set xem trước `preflight-20261102-sydney` cho stack `smart-lms` ngày 02/11/2026; stack ở `REVIEW_IN_PROGRESS`, chưa thực thi hoặc cấp phát EC2/RDS/S3. Xem [kết quả preflight](aws-preflight.md). Cần kiểm chứng dịch vụ, loại instance và model thực tế trước khi chuyển traffic. Không cam kết toàn bộ hạ tầng miễn phí. [AWS Free Tier FAQ](https://aws.amazon.com/free/free-tier-faqs/), [Pricing Calculator](https://calculator.aws/).

Template tạo EC2 t3.small, RDS PostgreSQL 17 db.t3.micro Single-AZ, EIP, hai S3 bucket private có versioning, CloudFront OAC, CloudWatch logs/alarms, SNS, Budget, origin secret và IAM role cho EC2. Deploy role GitHub là tùy chọn. RDS được mã hóa, không public, chỉ nhận kết nối từ EC2. Không có NAT Gateway hay ALB. CloudFront dùng HTTPS mặc định; kết nối CloudFront → EC2 dùng HTTP theo phương án tiết kiệm của đặc tả. Cần bổ sung origin HTTPS với chứng chỉ hợp lệ trước khi chuyển dữ liệu thực hoặc thông tin đăng nhập của người dùng qua hệ thống; hiện cấu hình chỉ đủ cho kiểm thử tổng hợp.

## 1. Chuẩn bị

1. Bật MFA, dùng danh tính quản trị được cấp quyền thay cho root. Kiểm tra thời hạn credit thực tế trong tài khoản.
2. Xác nhận selected Region ở **AWS Settings → View all projects → Overview → Additional Info → Region**. Dự án này dùng **Sydney `ap-southeast-2`**, đã xác nhận với chủ dự án và profile `smart-lms`. Template và kiểm tra cấu hình runtime từ chối Region khác. Tra managed prefix list `com.amazonaws.global.cloudfront.origin-facing` bằng VPC Console. Prefix list có trọng số55 trong quota Security Group; cần quota đủ. [AWS prefix lists](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/LocationsOfEdgeServers.html).
3. Giữ `EnableGitHubDeploy=false` cho lần triển khai đầu bằng phiên AWS hiện tại. Chỉ bật khi project cho phép GitHub OIDC: tạo hoặc dùng provider `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`, rồi truyền `GitHubOidcProviderArn`. Không tạo trùng provider hoặc thay đổi chính sách AWS quản lý để vượt lỗi từ chối. Khi tắt, stack không tạo deploy role và không xuất `DeployRoleArn`; CI kiểm thử vẫn hoạt động.
4. Dùng model Bedrock gọi trực tiếp **trong Sydney**: mặc định `amazon.nova-lite-v1:0` và `amazon.titan-embed-text-v2:0`. Không dùng inference profile liên vùng. Việc model xuất hiện trong danh sách không chứng minh gọi được: cần gọi thử bằng văn bản tổng hợp. Project mới có thể đang xác minh và tạm bị chặn inference; đợi xác minh xong trước khi chuyển traffic. Không cấp `bedrock:*` toàn project.
5. Stack tự sinh origin secret 64 ký tự trong Secrets Manager và đưa vào CloudFront qua dynamic reference. Output `OriginSecretArn` dùng để lấy secret cho `.env` EC2 bằng phiên quản trị; không đưa giá trị vào Git, lịch sử lệnh hoặc log. Không tự đổi secret khi backend chưa được cập nhật cùng giá trị.

## 2. Tạo stack

Upload `deploy/aws-stack.yml` vào CloudFormation Console, điền các parameters. Xem change set và ước tính giá rồi mới Execute. Cần chấp nhận tạo IAM resources. Giữ tên stack ngắn để tên CloudFront Function không vượt giới hạn64 ký tự.

Outputs gồm URL, bucket frontend/tài liệu, EC2 ID, RDS endpoint/secret ARN, origin secret ARN, CloudFront ID, log group; deploy role ARN chỉ có khi bật GitHub deployment. Xác nhận email SNS để nhận alarm.

EIP giữ origin ổn định khi stop/start EC2. CloudFront origin lấy public DNS của instance sau khi gắn EIP. Nếu thay EIP, kiểm tra lại origin trong Console.

## 3. Khởi tạo database và cấu hình runtime

EC2 UserData cài Node.js 22, npm, nginx, người dùng hệ thống riêng, tải CA RDS và tạo `/opt/smart-lms/shared`. Dùng Systems Manager Session Manager vào instance; không cần mở cổng22. Kiểm tra `/var/log/cloud-init-output.log` nếu bước cài đặt thất bại.

Tải mã nguồn lên EC2 bằng artifact CI hoặc sao chép source qua kênh đã được cấp quyền. Giữ `.env` ngoài release tại `/opt/smart-lms/shared/.env`, quyền640 root:smart-lms, thư mục shared quyền750. Dùng `deploy/.env.aws.example` làm mẫu. Không dán secrets vào PR, ảnh chụp hoặc log Actions.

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

Để đơn giản cho mini project, có thể dùng một role ứng dụng sở hữu schema để chạy migration; đây là quyền rộng hơn runtime tối thiểu và cần nêu trong báo cáo. Pipeline hiện chạy migration bằng `DATABASE_URL`, do đó phải cấp DDL cho role đó hoặc chạy migration riêng bằng role triển khai trước workflow và chỉnh bước release tương ứng. Không đưa master password vào tiến trình chạy API.

Điền `DATABASE_URL` có mật khẩu URL-encode, `DB_SSL=true`, CA path `/opt/smart-lms/shared/certs/global-bundle.pem`, `JWT_SECRET`, tên bucket và model IDs. `ORIGIN_SECRET` phải đúng parameter CloudFront. Không có AWS access key trong env: SDK dùng EC2 Instance Profile. Log backend vào systemd journal; cần cấu hình bộ thu riêng để chuyển log tới CloudWatch trước khi vận hành.

RDS TLS phải xác minh CA, không dùng `rejectUnauthorized:false`. [AWS RDS SSL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html).

Dịch vụ native và cách xem log được mô tả trong [running.md](running.md). `deploy/release.sh` chạy build/config/migration bằng người dùng riêng, cài unit systemd, cập nhật liên kết release và kiểm tra sức khỏe API qua loopback/proxy. Chưa xác nhận vận hành thật trên EC2.

## 4. Deploy lần đầu / CI/CD

Workflow nằm tại root repository `smart-lms`: `.github/workflows/smart-lms.yml`. Các working-directory dùng `backend` và `frontend`. Nếu chuyển vào monorepo, cập nhật các đường dẫn theo vị trí dự án.

Push/PR chạy build, unit test và integration bằng PostgreSQL 17 + pgvector cài trực tiếp trên runner Linux. Deployment chỉ chạy khi chọn Actions → Smart LMS → Run workflow trên main, bật `deploy`. OIDC trust chỉ cho phép repo và nhánh main đã cấu hình trong stack.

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

Trước lần chạy đầu, file shared `.env` và CA phải sẵn sàng. Profile AWS chặn `SEED_DEMO=true`. Giữ tài khoản cũ khi restore database; với database mới, dùng quy trình bootstrap admin có kiểm soát trong `deploy/bootstrap-first-admin.sql`.

## 5. Kiểm tra và giám sát

- Gọi `/api/v1/health` qua CloudFront, kiểm tra JSON và HTTP200.
- Đăng nhập, upload tài liệu, chờ ready, tạo quiz job và xem kết quả.
- Kiểm tra API thiếu token trả401; không được biến thành index.html/HTTP200. Function rewrite SPA chỉ gắn vào behavior S3.
- Kiểm tra EC2 không mở SSH; RDS không public; S3 bật Block Public Access.
- Trong CloudWatch, xem log group backend có request_id, latency và status. CPU EC2 và dung lượng RDS có alarm SNS; xác nhận email subscription.
- Template tạo dashboard với EC2 CPU, RDS connections/free storage và CloudFront requests/5xx; có alarm EC2 StatusCheckFailed. CloudFront metrics ở `us-east-1`; RAM/disk EC2 cần cài CloudWatch Agent bổ sung. Chưa có số liệu hoặc ảnh dashboard thực tế trong source.
- Chạy k6 với `scripts/loadtest.js` chỉ sau khi hiểu rate limit và ngân sách; không thử tải endpoint LLM. Không dùng PGlite để báo cáo hiệu năng RDS.

## 6. Rollback, backup và dọn tài nguyên

Giữ release trước trong `/opt/smart-lms/releases/<sha>`. Nếu health check lỗi, xem SSM output/logs, chạy `bash <previous-release>/deploy/release.sh` để build/restart phiên bản trước. Chỉ rollback ứng dụng khi schema tương thích; migration phá tương thích cần phục hồi backup đã kiểm chứng. `current` chuyển lúc khởi động dịch vụ mới; nếu health check thất bại, script khôi phục liên kết/config của release trước khi có sẵn. Migration database không tự đảo ngược.

Sao lưu RDS tự động7 ngày. Dùng `pg_dump` và xuất S3 trước ngày hết Free Plan; thử phục hồi ở database thử nghiệm. Không lưu dump hoặc secret vào repository.

RDS tự bật lại sau7 ngày stop; storage/backup/EIP vẫn có thể phát sinh phí khi dừng máy. [AWS RDS stop](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_StopInstance.html). Budget trong template gửi cảnh báo, không tự chặn mọi chi phí.

Khi kết thúc: xuất dữ liệu, tắt deletion protection RDS sau khi quyết định giữ backup; xóa stack theo quy trình AWS. Template giữ S3 và snapshot RDS để tránh mất dữ liệu, nên phải kiểm tra và dọn chúng riêng nếu muốn ngừng toàn bộ chi phí. Kiểm tra lại EIP, EBS, snapshots, S3 versions, log groups và Billing.
