# Chuẩn bị và triển khai AWS — 28/11/2026

Phương án hiện tại **không cần tên miền riêng**: dùng `https://<distribution>.cloudfront.net`. Xem [các dịch vụ cần dùng](aws-services.md). Không dùng Docker hoặc AI.

## Kiến trúc

```mermaid
flowchart LR
  Browser[Trình duyệt] -->|HTTPS| CF[CloudFront]
  CF -->|OAC| Web[S3 giao diện private]
  CF -->|VPC origin riêng| Proxy[nginx trên EC2]
  Proxy -->|loopback| API[Node.js và workers]
  API -->|TLS xác minh CA| DB[RDS PostgreSQL private]
  API -->|HTTPS| Docs[S3 tài liệu và bài nộp private]
```

Đường công khai dùng HTTPS do CloudFront cấp. Đoạn CloudFront → nginx dùng HTTP **trên kết nối VPC riêng**, thay cho HTTP qua Internet của template cũ; đây không phải TLS tới tận nginx. Nếu chính sách yêu cầu TLS mọi chặng, cần thiết kế origin có chứng chỉ phù hợp trước khi sử dụng cho workload đó. Nguồn: [VPC origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html), [chứng chỉ origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html).

EC2 giữ EIP trong subnet có đường ra Internet để cài gói, dùng SSM/SMTP mà không cần NAT Gateway. Public IPv4 không làm origin API. Khi website bật, EC2 chỉ nhận cổng 80 từ nhóm AWS quản lý `CloudFront-VPCOrigins-Service-SG` trong cùng VPC; không mở SSH, cổng Node.js hoặc RDS ra Internet.

Một EC2 và RDS Single-AZ phù hợp triển khai ban đầu, chưa phải cấu hình chịu lỗi nhiều máy/AZ. Budget 15 USD/tháng là cảnh báo, không phải giới hạn tự dừng. Xem **AWS Settings → Billing** và [AWS Pricing Calculator](https://calculator.aws/) trước Execute.

## 1. Đăng nhập và kiểm tra chỉ đọc

Selected Region là **Sydney `ap-southeast-2`**. Xác nhận tại **AWS Settings → View all projects → Overview → Additional Info → Region**. Profile `smart-lms` đã cấu hình Sydney; không tạo regional resources ở vùng khác.

Từ thư mục `smart-lms`, trên PowerShell:

```powershell
aws login --profile smart-lms
$stamp = Get-Date -Format yyyyMMdd-HHmmss
node scripts/aws-readiness.mjs --profile smart-lms --mode bootstrap --budget-email EMAIL_NHAN_CANH_BAO --out ".data/aws-review-$stamp.json" --parameters-out ".data/aws-parameters-$stamp.json"
```

Thay `EMAIL_NHAN_CANH_BAO` bằng email thật. Script chỉ đọc: kiểm tra gói Free/Paid còn hoạt động, prefix list Sydney, EC2/RDS được cung cấp, template và trạng thái stack. Báo cáo có SHA-256 template, không đọc giá trị secret. File dùng tên mới, không ghi đè kết quả trước. Phiên hết hạn báo `AWS_LOGIN_REQUIRED`; lỗi quyền cần xem project có bị dừng vì spend limit trong Billing và kiểm tra dịch vụ được cấp, không thay SCP/RCP để vượt lỗi.

`ready: true` ở chế độ bootstrap chỉ nghĩa là các kiểm tra đọc đã qua, không bảo đảm mọi quyền cấp phát/quota. Credit/spend limit phải xem tại AWS Settings. Trong đợt chuẩn bị 28/11, kiểm tra AWS sống bị chặn bởi phiên đăng nhập hết hạn.

Kiểm tra local: cfn-lint 1.58.0/schema Sydney và ba quy tắc Guard về RDS public/S3 public/mã hóa đã đạt. CI chạy `scripts/validate-aws-template.py`. Những kiểm tra này không thay thế pre-deployment validation của CloudFormation trên project thật.

## 2. Xem trước hạ tầng, giữ website tắt

Dùng template `deploy/aws-stack.yml` hiện tại và parameters vừa sinh. Giữ `EnableWebsite=false`, `CloudFrontVpcSecurityGroupId` và `WebsiteOrigin` rỗng, `EnableGitHubDeploy=false`. Prefix list và BudgetEmail phải đã điền.

```powershell
aws cloudformation create-change-set --profile smart-lms --region ap-southeast-2 --stack-name smart-lms --change-set-name "prepare-$stamp" --change-set-type CREATE --template-body file://deploy/aws-stack.yml --parameters "file://.data/aws-parameters-$stamp.json" --capabilities CAPABILITY_IAM
```

Lệnh dành cho stack chưa thực thi hoặc `REVIEW_IN_PROGRESS`. **Không execute change set cũ ngày 02/11**. Nếu stack đã chạy, dùng UPDATE và giữ parameter hiện tại; rà soát mọi replacement của RDS/S3. Dùng tên stack ngắn như `smart-lms` để tên resource CloudFront không quá dài.

Xem validation, giá, quyền và thay đổi trong Console trước khi bạn chọn Execute. Pre-deployment validation không bảo đảm runtime; audit CloudTrail dài hạn vẫn cần được xác nhận theo nhu cầu vận hành. Sau Execute, chờ stack hoàn tất; VPC origin có thể mất tới khoảng 15 phút. CloudFront vẫn disabled nhưng EC2/RDS/S3 đã có thể tính phí. Không tạo ALB, NAT Gateway hoặc Lambda.

## 3. Khóa API trước khi cài dữ liệu thật

Lấy `VpcId` trong Outputs. Trong EC2 → Security Groups, tìm nhóm bắt đầu `CloudFront-VPCOrigins-Service-SG` **đúng VPC đó**. Không tạo nhóm giả cùng tiền tố hoặc sửa nhóm AWS quản lý.

Update cùng stack/template: điền group ID vào `CloudFrontVpcSecurityGroupId` và giá trị Output `Url` vào `WebsiteOrigin`, giữ `EnableWebsite=false` và các parameter khác. CloudFormation thay rule bootstrap dùng prefix list bằng nguồn là nhóm VPC riêng. CORS cho PDF/tệp private chỉ cho origin CloudFront chính xác; dùng parameter sau bootstrap để tránh vòng phụ thuộc hạ tầng. Chờ UPDATE hoàn tất.

```powershell
node scripts/aws-readiness.mjs --profile smart-lms --mode release --stack smart-lms
```

Script đối chiếu nhóm AWS quản lý/cùng VPC, toàn bộ ingress rules, SSM online, RDS private/mã hóa/backup/deletion protection và S3 private/versioning/mã hóa. Trước khi bind, script báo chặn và liệt kê group ứng viên. Nếu project không cho phép VPC origin, dừng tại đây; không tự chuyển về public HTTP origin.

## 4. Chuẩn bị host và cấu hình

Dùng **Systems Manager → Session Manager**, không mở SSH. UserData cài Node.js 22, npm, nginx, CloudWatch Agent, logrotate và CA RDS:

```bash
sudo cloud-init status --wait
node --version
npm --version
sudo tail -n 80 /var/log/cloud-init-output.log
```

Copy `deploy/.env.aws.example` vào `/opt/smart-lms/shared/.env` bằng trình soạn thảo trên host. Không đặt bí mật vào Git, chat hoặc nội dung SSM Run Command. File `root:smart-lms`, quyền `640`; thư mục shared `750`. Không cần access key AWS trong env: runtime dùng Instance Profile.

Điền Outputs: RDS endpoint, DocsBucket, BackendLogGroup và URL CloudFront. Lấy giá trị OriginSecretArn qua Console bằng danh tính vận hành có quyền; secret phải khớp 64 ký tự. Tạo JWT secret ngẫu nhiên tối thiểu 32 byte và giữ giữa các release. Không dùng master RDS password để chạy API: tạo role ứng dụng riêng. Dự án nhỏ có thể dùng role sở hữu schema để chạy migration, với quyền rộng hơn runtime tối thiểu; môi trường chặt hơn cần tách role migration/runtime và cấp lại quyền sau migration.

RDS dùng `DB_SSL=true`, CA `/opt/smart-lms/shared/certs/global-bundle.pem`; không thêm SSL query parameters vào DATABASE_URL. Giữ `HOST=127.0.0.1`, `PORT=3000`, `TRUST_PROXY=1`, `RUN_MIGRATIONS=false`, `SEED_DEMO=false` và Swagger tắt. `PUBLIC_APP_URL` là origin HTTPS chính xác, không đường dẫn hoặc dấu `/` cuối. Không khai báo CORS riêng thì AWS profile dùng origin này. Thiếu cấu hình, placeholder hoặc sai vùng sẽ bị chặn.

SMTP/SES là tùy chọn. Chưa cấu hình thì giao diện báo khôi phục email chưa khả dụng. Khi bật SES cần xác minh sender và xử lý [sandbox/production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html). SNS/Budgets không cần SES hoặc tên miền riêng.

## 5. Release và chuyển dữ liệu

Chỉ đóng gói mã đã commit:

```powershell
$sha = git rev-parse HEAD
git archive --format=tar.gz --output=".data/lms-$sha.tgz" $sha backend deploy
aws s3 cp ".data/lms-$sha.tgz" "s3://DOCS_BUCKET/deploy-artifacts/$sha.tgz" --profile smart-lms --region ap-southeast-2
```

Trên EC2, tải và giải nén vào `/opt/smart-lms/releases/<full-sha>`. Nếu có dữ liệu cũ: dừng ghi nguồn, backup và restore vào RDS trống trước. Sau đó:

```bash
sudo bash /opt/smart-lms/releases/<full-sha>/deploy/release.sh --prepare-only
```

Prepare-only cài/build, kiểm tra cấu hình, áp dụng migration và kiểm tra quyền đọc của service; chưa đổi symlink current hay khởi động API/proxy. **Backup RDS trước mọi migration**, kể cả prepare-only. Chuyển cả tài liệu lớp và tệp bài nộp/lịch sử vào S3 rồi mới khởi động API; xem [aws-migration.md](aws-migration.md). Công cụ kiểm tra SHA-256, không ghi đè file khác và không xóa nguồn. Nguồn AWS S3 phải cùng Sydney, không cross-Region.

Khi đã đủ dữ liệu:

```bash
sudo bash /opt/smart-lms/releases/<full-sha>/deploy/release.sh
```

Script giữ code chỉ đọc cho service, ghi revision, cài systemd/nginx, CloudWatch Agent và log rotation; kiểm tra API/DB qua loopback và nginx. Nếu chuyển dịch vụ lỗi, khôi phục cấu hình/liên kết release trước khi có; **không đảo migration database**. Database mới không seed demo: tạo tài khoản chủ dự án qua đường vận hành kiểm soát rồi dùng `deploy/bootstrap-first-admin.sql` cho đúng tài khoản đã sở hữu. Database restore giữ tài khoản cũ.

## 6. Giao diện và kiểm tra công khai

Build riêng cho AWS, không đổi mặc định Render của repo trước khi quyết định chuyển traffic:

```powershell
$env:VITE_API_BASE='/api/v1'
npm run build --prefix frontend
node scripts/stamp-frontend.mjs $sha
```

Upload assets trước với cache immutable, các file public khác kế tiếp, `index.html` cuối với no-cache. Giữ assets hash của release cũ cho tab đang mở; không `sync --delete` cả bucket. Workflow AWS đã làm đúng thứ tự, chờ invalidation và đối chiếu revision hai phần.

Sau khi private ingress và host checks đạt, update stack chỉ đổi `EnableWebsite=true`. Chờ distribution triển khai xong và xuất bản frontend. Dùng URL AWS cấp:

```powershell
node scripts/aws-smoke.mjs https://DISTRIBUTION.cloudfront.net --expect-revision $sha
```

Kiểm tra chỉ đọc: health/DB, revision frontend/backend, API chưa đăng nhập vẫn 401 JSON/no-store, HTML/asset và security headers. Sau đó nghiệm thu trong lớp thử: đăng nhập đúng vai trò, tài liệu, lịch sử bài nộp, tiếp tục đề trộn, nộp/chấm và báo cáo. Đạt rồi mới chuyển traffic/ngừng host cũ.

## 7. Log, restart và backup

```bash
sudo systemctl status smart-lms nginx amazon-cloudwatch-agent smart-lms-logrotate.timer
sudo tail -n 80 /var/log/smart-lms/backend.log
sudo journalctl -u smart-lms -n 80 --no-pager
```

API stdout/stderr nằm trong file; journal giữ vòng đời dịch vụ. Agent đẩy backend/nginx logs lên log group và hai metric RAM/ổ đĩa gốc vào namespace `SmartLMS`. Logrotate kiểm tra mỗi giờ, giữ 7 bản, xoay theo ngày/kích thước. Nginx không ghi query string/header bí mật. IP người dùng lấy từ địa chỉ cuối do CloudFront thêm, chỉ tin peer VPC và các dải origin-facing chính thức của CloudFront. Timer cập nhật dải IP AWS mỗi ngày, kiểm tra nginx trước reload và giữ bản trước khi cập nhật lỗi.

Xác nhận email SNS, log stream và metric mới. Kiểm tra restart sau lỗi/reboot trên EC2 thật trước vận hành. CI kiểm tra nginx thật/Linux và cấu hình; không chứng minh systemd/agent/RDS/S3 đã chạy trên EC2 của bạn.

RDS backup tự động 7 ngày, deletion protection; hai bucket versioned/retained. Thử restore RDS snapshot vào database riêng và đối chiếu S3 versions trước khi nhận dữ liệu quan trọng. `scripts/backup.mjs` dành cho database + uploads **filesystem**, không phải backup toàn bộ S3.

## 8. CI và dọn tài nguyên

Push/PR chỉ chạy kiểm tra. Deploy chỉ chạy workflow_dispatch `deploy=true`. Lần đầu giữ GitHub deploy tắt; chỉ bật OIDC khi project cho phép, không thay SCP/RCP. Variables: `AWS_REGION`, `LMS_DEPLOY_ROLE_ARN`, `LMS_WEB_BUCKET`, `LMS_DOCS_BUCKET`, `LMS_INSTANCE_ID`, `LMS_CF_ID`.

Trước khi dọn, quyết định phần giữ lại. Dừng API, update `EnableWebsite=false`, bỏ binding `CloudFrontVpcSecurityGroupId` sau khi website tắt để gỡ phụ thuộc nhóm CloudFront quản lý. Backup, tắt RDS deletion protection khi thực sự muốn xóa, rồi delete stack. S3/log retained, RDS snapshots, versions, EBS/EIP còn lại phải kiểm tra riêng trong Billing. Stop máy không đồng nghĩa hết phí. Đợt chuẩn bị này không tự tạo hoặc dọn tài nguyên AWS của bạn.

## Bằng chứng của bản chuẩn bị

[CI Linux `34eca20` đạt](https://github.com/thedau/smart-lms/actions/runs/46119136585): 51 unit backend, 56 frontend, 11 kiểm tra công cụ, 27 template, 14 nginx thật, 16 chuyển tệp, 12 UI, 628 API và 54 backup/restore. Deploy job được bỏ qua; không có tài nguyên AWS được cấp phát trong đợt này. Xem [kết quả và giới hạn](verification.md).
