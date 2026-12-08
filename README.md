# Smart LMS — Hệ thống Quản lý Học tập Trực tuyến

Ứng dụng quản lý học tập trực tuyến giao diện tiếng Việt dành cho **Quản trị viên (Admin)**, **Giảng viên (Teacher)** và **Sinh viên (Student)**, được xây dựng bằng **React + Vite**, **NestJS + TypeORM** và **PostgreSQL 17**, tích hợp sẵn kịch bản Hạ tầng dạng Mã (**AWS CloudFormation**) để triển khai thực tế lên **Amazon Web Services (AWS)**.

---

## Mục lục

1. [Tổng quan & Tính năng chính](#1-tổng-quan--tính-năng-chính)
2. [Kiến trúc & Công nghệ](#2-kiến-trúc--công-nghệ)
3. [Chạy nhanh trên máy cá nhân (Local)](#3-chạy-nhanh-trên-máy-cá-nhân-local)
4. [Hướng dẫn triển khai Web lên AWS từ A–Z (Chi tiết cho người mới)](#4-hướng-dẫn-triển-khai-web-lên-aws-từ-az-chi-tiết-cho-người-mới)
   - [4.1. Kiến trúc triển khai thực tế trên AWS](#41-kiến-trúc-triển-khai-thực-tế-trên-aws)
   - [4.2. Yêu cầu chuẩn bị](#42-yêu-cầu-chuẩn-bị)
   - [Bước 1 — Đăng nhập AWS CLI & kiểm tra gói dịch vụ](#bước-1--đăng-nhập-aws-cli--kiểm-tra-gói-dịch-vụ)
   - [Bước 2 — Kiểm tra kịch bản hạ tầng CloudFormation](#bước-2--kiểm-tra-kịch-bản-hạ-tầng-cloudformation)
   - [Bước 3 — Khởi tạo đồng bộ 41 tài nguyên hạ tầng](#bước-3--khởi-tạo-đồng-bộ-41-tài-nguyên-hạ-tầng)
   - [Bước 4 — Biên dịch Web, đóng gói `.tgz` và tải lên S3 riêng tư](#bước-4--biên-dịch-web-đóng-gói-tgz-và-tải-lên-s3-riêng-tư)
   - [Bước 5 — Cài đặt ứng dụng lên máy chủ EC2 qua Systems Manager (Không cần SSH)](#bước-5--cài-đặt-ứng-dụng-lên-máy-chủ-ec2-qua-systems-manager-không-cần-ssh)
   - [Bước 6 — Kiểm thử tự động & tạo tài khoản Admin đầu tiên](#bước-6--kiểm-thử-tự-động--tạo-tài-khoản-admin-đầu-tiên)
   - [Bước 7 — Cập nhật phiên bản Web mới (Redeploy khi sửa mã nguồn)](#bước-7--cập-nhật-phiên-bản-web-mới-redeploy-khi-sửa-mã-nguồn)
   - [Bước 8 — Giám sát vận hành & thu hồi tài nguyên tiết kiệm chi phí](#bước-8--giám-sát-vận-hành--thu-hồi-tài-nguyên-tiết-kiệm-chi-phí)
   - [Xử lý các lỗi thường gặp khi deploy AWS](#xử-lý-các-lỗi-thường-gặp-khi-deploy-aws)
5. [Hướng dẫn sử dụng hệ thống chi tiết theo từng vai trò](#5-hướng-dẫn-sử-dụng-hệ-thống-chi-tiết-theo-từng-vai-trò)
   - [5.1. Đăng ký, đăng nhập & bảo mật tài khoản](#51-đăng-ký-đăng-nhập--bảo-mật-tài-khoản)
   - [5.2. Hướng dẫn cho Quản trị viên (Admin)](#52-hướng-dẫn-cho-quản-trị-viên-admin)
   - [5.3. Hướng dẫn cho Giảng viên (Teacher)](#53-hướng-dẫn-cho-giảng-viên-teacher)
   - [5.4. Hướng dẫn cho Sinh viên (Student)](#54-hướng-dẫn-cho-sinh-viên-student)
6. [Kiểm thử chất lượng mã nguồn](#6-kiểm-thử-chất-lượng-mã-nguồn)
7. [Cấu trúc thư mục & Tài liệu chi tiết](#7-cấu-trúc-thư-mục--tài-liệu-chi-tiết)

---

## 1. Tổng quan & Tính năng chính

- **Quản trị viên (Admin):** Quản lý toàn bộ tài khoản người dùng, tìm kiếm theo email, cấp/chuyển đổi vai trò (*Sinh viên / Giảng viên / Quản trị viên*) và theo dõi tình trạng vận hành hệ thống.
- **Giảng viên (Teacher):** Tạo khóa học công khai hoặc lớp riêng dùng mã mời; biên soạn bài giảng; tải lên học liệu **PDF / DOCX / TXT** có trích xuất nội dung tự động bằng tiến trình nền; quản lý ngân hàng câu hỏi (nhập tay hoặc nhập hàng loạt từ **JSON / Excel / CSV**); tổ chức kiểm tra trực tuyến trộn đề theo từng lượt sinh viên; giao bài tập nộp tệp; chấm điểm tự luận theo tiêu chí **Rubric**; theo dõi tiến độ học tập của cả lớp và xuất bảng điểm **CSV**.
- **Sinh viên (Student):** Ghi danh lớp học; đọc giáo trình PDF trực tuyến ngay trên trình duyệt (tự nhớ số trang đang đọc dở); tạo ghi chú cá nhân và trao đổi hỏi đáp gắn với từng bài giảng; làm bài kiểm tra trực tuyến có đồng hồ đồng bộ máy chủ và tự động lưu đáp án về cơ sở dữ liệu; xem kết quả kèm lời giải, ôn tập với **Sổ câu sai**, theo dõi **Lộ trình học tập** và xuất lịch kiểm tra ra tệp `.ics`.

---

## 2. Kiến trúc & Công nghệ

| Thành phần | Công nghệ sử dụng |
| :--- | :--- |
| **Giao diện (Frontend)** | React, TypeScript, Vite, trình đọc PDF tích hợp theo dải trang (`HTTP Range`) |
| **Máy chủ API (Backend)** | NestJS, Node.js 22, TypeORM, JWT ngắn hạn + Refresh Token xoay vòng, băm mật khẩu `bcrypt` |
| **Cơ sở dữ liệu** | PostgreSQL 17 (46 bảng dữ liệu nghiệp vụ; tích hợp sẵn PGlite WASM khi chạy thử trên máy cá nhân) |
| **Lưu trữ tệp học liệu** | Amazon S3 riêng tư + Presigned URL hiệu lực 5 phút (hoặc thư mục cục bộ khi chạy local) |
| **Hạ tầng đám mây AWS** | CloudFormation (`deploy/aws-apigw-stack.yml`), API Gateway (HTTP API) + VPC Link + Cloud Map, EC2 (Amazon Linux 2023 + Nginx + `systemd`), RDS PostgreSQL, S3, Systems Manager (SSM), Secrets Manager, CloudWatch, SNS & AWS Budgets |

---

## 3. Chạy nhanh trên máy cá nhân (Local)

Bạn có thể khởi chạy đầy đủ toàn bộ website trên máy cá nhân mà **chưa cần AWS hay cài đặt PostgreSQL rời**.

**Yêu cầu:** Node.js **22.16+** và `npm`.

```powershell
git clone https://github.com/thedau/smart-lms.git
cd smart-lms
npm install
npm run setup
npm run dev
```

- Truy cập ứng dụng trên trình duyệt tại: **http://127.0.0.1:5173** (API chạy cổng `3000`, dữ liệu local lưu trong `.data/`).
- Nhấn `Ctrl + C` để dừng (chỉ chạy một phiên `npm run dev` tại một thời điểm).

**Tài khoản mẫu (chỉ tạo ở môi trường local khi `SEED_DEMO=true`):**

| Vai trò | Email đăng nhập | Mật khẩu local |
| :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@smartlms.local` | `Demo@12345` |
| **Giảng viên (Teacher)** | `teacher@smartlms.local` | `Demo@12345` |
| **Sinh viên (Student)** | `student@smartlms.local` | `Demo@12345` |

> **Lưu ý bảo mật:** Trên môi trường triển khai AWS công khai, cờ `SEED_DEMO=false` luôn được bật để hệ thống **không tạo** các tài khoản mẫu nêu trên.

---

## 4. Hướng dẫn triển khai Web lên AWS từ A–Z (Chi tiết cho người mới)

Phần này hướng dẫn đầy đủ từng bước để bất kỳ ai cũng có thể triển khai **Smart LMS** lên một **Project AWS** (tương thích hoàn toàn với gói **AWS Free Plan** có tín dụng miễn phí lẫn gói **Paid Plan**) mà **không cần mua tên miền riêng** và **không cần mở cổng SSH (`22`)**.

### 4.1. Kiến trúc triển khai thực tế trên AWS

```mermaid
flowchart LR
  User["Trình duyệt người dùng"] -->|"HTTPS mặc định (TLS)"| APIGW["Amazon API Gateway\n(HTTP API)"]
  APIGW -->|"VPC Link + Header X-Lms-Origin"| Nginx["Nginx trên EC2\n(Cổng 80 nội bộ)"]
  Nginx -->|"Tệp giao diện tĩnh"| SPA["React Build\n/var/www/smart-lms/current"]
  Nginx -->|"/api/* -> 127.0.0.1:3000"| Nest["NestJS API & Workers\n(systemd)"]
  Nest -->|"TLS verify-full (CA)"| RDS["Amazon RDS PostgreSQL 17\n(Private Subnets)"]
  Nest -->|"IAM Role + Presigned URL"| S3["Amazon S3 Private\n(DocsBucket & WebBucket)"]
```

**Lý do chọn kiến trúc này:**
1. **Có sẵn đường dẫn HTTPS miễn phí không cần tên miền:** Amazon API Gateway (HTTP API) cấp sẵn địa chỉ `https://<api-id>.execute-api.ap-southeast-2.amazonaws.com` có chứng chỉ TLS hợp lệ và hoạt động ngay trên gói AWS Free Plan (không gặp rào cản chờ xác minh thủ công như CloudFront).
2. **Bảo vệ nhiều lớp cho máy chủ và dữ liệu:**
   - Máy chủ **EC2** đóng hoàn toàn cổng SSH (`22`) và cổng Node.js (`3000`); nhóm bảo mật `AppSG` chỉ nhận cổng TCP `80` từ nhóm bảo mật `VpcLinkSG` của API Gateway nội bộ, kèm xác thực tiêu đề bí mật `X-Lms-Origin` (64 ký tự từ Secrets Manager).
   - Cơ sở dữ liệu **RDS PostgreSQL 17** nằm trong hai dải mạng kín (`Private Subnets`, `PubliclyAccessible = false`), chỉ nhận cổng `5432` từ `AppSG` qua kết nối mã hóa TLS.
   - Hai kho **Amazon S3** (`DocsBucket`, `WebBucket`) bật đầy đủ 4 cờ chặn truy cập công khai (`BlockPublicAccess`), mã hóa `AES256` và lưu phiên bản (`Versioning`).
3. **Tự động hóa trọn gói 41 tài nguyên:** Tệp [`deploy/aws-apigw-stack.yml`](deploy/aws-apigw-stack.yml) khởi tạo đồng bộ mạng VPC, tường lửa, EC2, RDS, S3, Secrets Manager, Cloud Map, VPC Link, API Gateway, CloudWatch Logs/Alarms/Dashboard và cảnh báo ngân sách AWS Budgets.

---

### 4.2. Yêu cầu chuẩn bị

1. **Cài đặt công cụ trên máy cá nhân:**
   - [Node.js 22.16+](https://nodejs.org/) và `npm`
   - [Git](https://git-scm.com/) và `tar` (có sẵn trên Windows 10/11, macOS và Linux)
   - [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) (kiểm tra bằng `aws --version`)
2. **Kiểm tra Project AWS trước khi chạy lệnh:**
   - Mở [AWS Settings](https://settings.aws.com/) → **View all projects** → chọn project của bạn → **Overview** → **Additional Info** → xác nhận **Region** (Selected Region) là **`ap-southeast-2`** (*Asia Pacific – Sydney*).
   - Vào **AWS Settings → Billing** để kiểm tra trạng thái gói (**Free** hoặc **Paid**), số dư tín dụng (Credit) và hạn mức chi tiêu (Spend limit).

> Các lệnh PowerShell dưới đây chạy tại thư mục gốc của kho mã nguồn `smart-lms/`. (Trên macOS/Linux Bash, chỉ cần thay cú pháp biến `$ten = ...` bằng `ten=...`).

---

### Bước 1 — Đăng nhập AWS CLI & kiểm tra gói dịch vụ

Cấu hình vùng `ap-southeast-2` cho hồ sơ `smart-lms` và đăng nhập phiên tạm thời qua trình duyệt (không cần tạo Access Key tĩnh):

```powershell
aws configure set region ap-southeast-2 --profile smart-lms
aws login --profile smart-lms

# Kiểm tra phiên đăng nhập nhận đúng Project AWS:
aws sts get-caller-identity --profile smart-lms --region ap-southeast-2

# Kiểm tra Project đang ở gói FREE hay PAID:
aws freetier get-account-plan-state --profile smart-lms --region us-east-1
```

- Ghi nhớ giá trị `accountPlanType`:
  - **`FREE`**: Ở Bước 3 đặt `RdsBackupRetentionDays=1` (gói Free giới hạn lưu bản sao lưu tự động RDS tối đa 1 ngày).
  - **`PAID`**: Có thể đặt `RdsBackupRetentionDays=7` (hoặc `1` nếu chỉ thử nghiệm).

---

### Bước 2 — Kiểm tra kịch bản hạ tầng CloudFormation

Xác thực cú pháp kịch bản `deploy/aws-apigw-stack.yml` trực tiếp với dịch vụ AWS CloudFormation tại vùng Sydney (hoàn toàn miễn phí):

```powershell
aws cloudformation validate-template `
  --profile smart-lms `
  --region ap-southeast-2 `
  --template-body file://deploy/aws-apigw-stack.yml
```

Khi kết quả trả về danh sách tham số và `"Capabilities": ["CAPABILITY_IAM"]` không báo lỗi, kịch bản đã sẵn sàng để khởi tạo.

---

### Bước 3 — Khởi tạo đồng bộ 41 tài nguyên hạ tầng

**1. Tạo bản xem trước thay đổi (Change Set) với email nhận cảnh báo ngân sách của bạn:**

```powershell
$AlertEmail = "email-cua-ban@example.com"   # <-- Thay bằng email thật của bạn
$BackupDays = "1"                           # <-- "1" cho gói Free Plan, "7" cho gói Paid Plan

aws cloudformation create-change-set `
  --profile smart-lms `
  --region ap-southeast-2 `
  --stack-name smart-lms `
  --change-set-name initial-setup `
  --change-set-type CREATE `
  --template-body file://deploy/aws-apigw-stack.yml `
  --capabilities CAPABILITY_IAM `
  --parameters `
    ParameterKey=Project,ParameterValue=smart-lms `
    ParameterKey=BudgetEmail,ParameterValue=$AlertEmail `
    ParameterKey=MonthlyBudgetUSD,ParameterValue=15 `
    ParameterKey=RdsBackupRetentionDays,ParameterValue=$BackupDays
```

**2. Chờ bản xem trước sẵn sàng rồi kích hoạt cấp phát chính thức (mất khoảng 7–10 phút):**

```powershell
aws cloudformation wait change-set-create-complete `
  --profile smart-lms --region ap-southeast-2 `
  --stack-name smart-lms --change-set-name initial-setup

aws cloudformation execute-change-set `
  --profile smart-lms --region ap-southeast-2 `
  --stack-name smart-lms --change-set-name initial-setup

aws cloudformation wait stack-create-complete `
  --profile smart-lms --region ap-southeast-2 --stack-name smart-lms
```

**3. Trích xuất tự động toàn bộ thông số kết nối (`Outputs`) vào biến PowerShell:**

```powershell
$outputs = aws cloudformation describe-stacks `
  --profile smart-lms --region ap-southeast-2 `
  --stack-name smart-lms --query "Stacks[0].Outputs" | ConvertFrom-Json

$outMap = @{}
foreach ($o in $outputs) { $outMap[$o.OutputKey] = $o.OutputValue }

$AppUrl       = $outMap["Url"]
$InstanceId   = $outMap["InstanceId"]
$DocsBucket   = $outMap["DocsBucket"]
$WebBucket    = $outMap["WebBucket"]
$DbEndpoint   = $outMap["DatabaseEndpoint"]
$DbSecretArn  = $outMap["DatabaseSecretArn"]
$OrgSecretArn = $outMap["OriginSecretArn"]

Write-Host "Website HTTPS URL : $AppUrl"
Write-Host "EC2 Instance ID   : $InstanceId"
Write-Host "Docs S3 Bucket    : $DocsBucket"
Write-Host "Web S3 Bucket     : $WebBucket"
Write-Host "RDS Endpoint      : $DbEndpoint"
```

---

### Bước 4 — Biên dịch Web, đóng gói `.tgz` và tải lên S3 riêng tư

Biên dịch giao diện React với `VITE_API_BASE=/api/v1` để giao diện và API dùng chung một đường dẫn HTTPS (tránh lỗi khác nguồn CORS), gắn thẻ phiên bản Git SHA, nén thành 2 tệp `.tgz` và tải lên 2 bucket S3 riêng tư:

```powershell
$sha = (git rev-parse HEAD).Trim()

# 1. Biên dịch giao diện sản xuất và gắn thẻ meta phiên bản lms-build
npm ci --prefix frontend
$env:VITE_API_BASE = "/api/v1"
npm run build --prefix frontend
node scripts/stamp-frontend.mjs $sha

# 2. Đóng gói mã nguồn Backend + deploy/ và gói giao diện tĩnh
New-Item -ItemType Directory -Force -Path .data | Out-Null
git archive --format=tar.gz --output=".data/lms-$sha.tgz" $sha backend deploy
tar -czf ".data/lms-web-$sha.tgz" -C frontend/dist .

# 3. Tải 2 gói cài đặt lên kho S3 riêng tư tại vùng Sydney
aws s3 cp ".data/lms-$sha.tgz" "s3://$DocsBucket/deploy-artifacts/$sha.tgz" `
  --profile smart-lms --region ap-southeast-2

aws s3 cp ".data/lms-web-$sha.tgz" "s3://$WebBucket/releases/$sha.tgz" `
  --profile smart-lms --region ap-southeast-2
```

---

### Bước 5 — Cài đặt ứng dụng lên máy chủ EC2 qua Systems Manager (Không cần SSH)

**1. Đọc sẵn hai khóa bí mật do CloudFormation tự sinh (trên máy cá nhân):**

```powershell
$DbMasterJson = aws secretsmanager get-secret-value `
  --profile smart-lms --region ap-southeast-2 `
  --secret-id $DbSecretArn --query SecretString --output text | ConvertFrom-Json

$OriginSecret = aws secretsmanager get-secret-value `
  --profile smart-lms --region ap-southeast-2 `
  --secret-id $OrgSecretArn --query SecretString --output text

Write-Host "RDS Master Password (lms_owner) : $($DbMasterJson.password)"
Write-Host "Origin Secret (64 ký tự)        : $OriginSecret"
```

*(Giữ thông tin này để điền vào bước cài đặt trên EC2 bên dưới; tuyệt đối không đưa vào Git.)*

**2. Mở cửa sổ dòng lệnh EC2 ngay trên trình duyệt bằng Session Manager:**
- Vào **AWS Management Console** (chọn vùng **Sydney `ap-southeast-2`**) → **EC2** → **Instances**.
- Chọn máy chủ **`smart-lms-app`** (`$InstanceId`) → nhấn **Connect** → chọn tab **Session Manager** → nhấn **Connect**.

**3. Thực thi lần lượt 4 khối lệnh Bash trên cửa sổ EC2:**

*(a) Chờ khởi tạo ban đầu (`cloud-init`) hoàn tất (UserData đã tự tạo 2 GB Swap, cài Node.js 22, Nginx, CloudWatch Agent và chứng chỉ RDS CA) rồi cài trình khách `postgresql17`:*

```bash
sudo bash
cloud-init status --wait
dnf install -y postgresql17 awscli
node --version   # Xác nhận Node.js v22.x
```

*(b) Tạo tài khoản cơ sở dữ liệu riêng `lms_app` cho ứng dụng (thay `<RDS_ENDPOINT>` bằng giá trị `DatabaseEndpoint` ở Bước 3, nhập mật khẩu `lms_owner` khi được hỏi):*

```bash
APP_DB_PASS="$(openssl rand -hex 24)"
echo "Mật khẩu lms_app vừa sinh: $APP_DB_PASS"

PGSSLMODE=verify-full \
PGSSLROOTCERT=/opt/smart-lms/shared/certs/global-bundle.pem \
psql -h <RDS_ENDPOINT> -U lms_owner -d lms -W <<SQL
CREATE ROLE lms_app LOGIN PASSWORD '${APP_DB_PASS}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT CONNECT ON DATABASE lms TO lms_app;
GRANT USAGE, CREATE ON SCHEMA public TO lms_app;
SQL
```

*(c) Tạo tệp cấu hình môi trường `/opt/smart-lms/shared/.env` (thay các giá trị `<...>` bằng giá trị thật từ Bước 3 và bước trên):*

```bash
JWT_SEC="$(openssl rand -hex 32)"

cat >/opt/smart-lms/shared/.env <<EOF
DEPLOYMENT_TARGET=aws
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
UPLOAD_DIR=/opt/smart-lms/shared/uploads
DATABASE_URL=postgresql://lms_app:${APP_DB_PASS}@<RDS_ENDPOINT>:5432/lms
DB_SSL=true
DB_SSL_CA=/opt/smart-lms/shared/certs/global-bundle.pem
DB_POOL_SIZE=10
JWT_SECRET=${JWT_SEC}
STORAGE_PROVIDER=s3
S3_DOCS_BUCKET=<DOCS_BUCKET>
AWS_REGION=ap-southeast-2
PUBLIC_APP_URL=<APP_HTTPS_URL>
BACKEND_LOG_GROUP=/smart-lms/backend
ORIGIN_SECRET=<ORIGIN_SECRET_64_KY_TU>
TRUST_PROXY=1
RUN_MIGRATIONS=false
SEED_DEMO=false
ENABLE_SWAGGER=false
EOF

chown root:smart-lms /opt/smart-lms/shared/.env
chmod 640 /opt/smart-lms/shared/.env
```

*(d) Tải 2 gói cài đặt từ S3, chạy `deploy/release.sh` (tự động build NestJS, kiểm tra `.env`, khởi tạo 46 bảng dữ liệu qua TLS, bật `systemd` và CloudWatch Agent) và kích hoạt cấu hình Nginx cho cổng API Gateway:*

```bash
SHA="<MA_COMMIT_GIT_40_KY_TU>"
DOCS_BUCKET="<DOCS_BUCKET>"
WEB_BUCKET="<WEB_BUCKET>"

mkdir -p "/opt/smart-lms/releases/${SHA}" /var/www/smart-lms/current
aws s3 cp "s3://${DOCS_BUCKET}/deploy-artifacts/${SHA}.tgz" /tmp/backend.tgz --region ap-southeast-2
aws s3 cp "s3://${WEB_BUCKET}/releases/${SHA}.tgz" /tmp/web.tgz --region ap-southeast-2

tar -xzf /tmp/backend.tgz -C "/opt/smart-lms/releases/${SHA}"
rm -rf /var/www/smart-lms/current/*
tar -xzf /tmp/web.tgz -C /var/www/smart-lms/current
chmod -R a+rX /var/www/smart-lms/current
rm -f /tmp/backend.tgz /tmp/web.tgz

# Chạy kịch bản phát hành tự động (build, check-config, migrate 46 bảng, bật systemd & CloudWatch)
bash "/opt/smart-lms/releases/${SHA}/deploy/release.sh"

# Kích hoạt cấu hình Nginx phục vụ SPA + reverse proxy /api/ cho API Gateway VPC Link
export ORIGIN_SECRET="$(grep '^ORIGIN_SECRET=' /opt/smart-lms/shared/.env | cut -d= -f2)"
envsubst '${ORIGIN_SECRET}' < "/opt/smart-lms/releases/${SHA}/deploy/nginx.apigw.conf.template" > /etc/nginx/conf.d/smart-lms.conf
chmod 600 /etc/nginx/conf.d/smart-lms.conf
nginx -t && systemctl reload nginx

# Kiểm tra nhanh tại chỗ:
curl --fail --silent -H "X-Lms-Origin: ${ORIGIN_SECRET}" http://127.0.0.1/api/v1/health && echo " -> BACKEND & RDS OK"
```

---

### Bước 6 — Kiểm thử tự động & tạo tài khoản Admin đầu tiên

**1. Chạy công cụ kiểm thử tự động 9 tiêu chí (`aws-smoke.mjs`) từ máy cá nhân:**

```powershell
node scripts/aws-smoke.mjs $AppUrl --expect-revision $sha
```

Khi kết quả hiển thị `"ready": true` và cả 9 hạng mục đều `"passed": true`, toàn bộ chuỗi **HTTPS API Gateway → VPC Link → Nginx → NestJS → RDS PostgreSQL** và giao diện React đã hoạt động đúng phiên bản.

**2. Đăng ký và cấp quyền Quản trị viên (Admin) đầu tiên:**

1. Mở trình duyệt truy cập địa chỉ `$AppUrl` (dạng `https://xxxxxxxxxx.execute-api.ap-southeast-2.amazonaws.com`).
2. Nhấn **Đăng ký**, tạo tài khoản bằng email của bạn (mặc định tài khoản mới có vai trò **Sinh viên**).
3. Trong cửa sổ **Session Manager** trên EC2, thay email vừa đăng ký vào kịch bản nâng quyền có kiểm soát `deploy/bootstrap-first-admin.sql` và thực thi:

```bash
cp /opt/smart-lms/current/deploy/bootstrap-first-admin.sql /tmp/make-admin.sql
sed -i 's/REPLACE_WITH_YOUR_EXISTING_ACCOUNT_EMAIL/email-cua-ban@example.com/' /tmp/make-admin.sql

PGSSLMODE=verify-full \
PGSSLROOTCERT=/opt/smart-lms/shared/certs/global-bundle.pem \
psql -h <RDS_ENDPOINT> -U lms_owner -d lms -W -f /tmp/make-admin.sql
rm -f /tmp/make-admin.sql
```

4. Đăng nhập lại trên website: bạn đã có toàn quyền **Quản trị viên (Admin)** để cấp vai trò **Giảng viên** cho các tài khoản giảng dạy khác.

---

### Bước 7 — Cập nhật phiên bản Web mới (Redeploy khi sửa mã nguồn)

Mỗi khi bạn chỉnh sửa mã nguồn và commit lên Git, chỉ cần thực hiện lại **3 thao tác ngắn gọn** (không cần tạo lại hạ tầng hay cấu hình lại `.env`):
1. Chạy lại **Bước 4** trên máy cá nhân để build giao diện, đóng gói `.tgz` với mã commit `$sha` mới và đẩy lên S3.
2. Mở **Session Manager** trên EC2, chạy lại khối lệnh **3(d)** của **Bước 5** với giá trị `SHA` mới. Kịch bản `release.sh` tự giữ lại bản phát hành cũ trong `/opt/smart-lms/releases/` và tự động khôi phục (rollback) nếu phiên bản mới không vượt qua kiểm tra sức khỏe `/api/v1/health`.
3. Chạy lại `node scripts/aws-smoke.mjs $AppUrl --expect-revision $sha` để xác nhận website đã chạy đúng mã commit mới.

---

### Bước 8 — Giám sát vận hành & thu hồi tài nguyên tiết kiệm chi phí

**1. Theo dõi hoạt động thực tế:**
- Mở hộp thư `$AlertEmail` và bấm **Confirm subscription** trong email từ **AWS Notifications (SNS)** để nhận cảnh báo khi CPU/RAM/ổ đĩa vượt ngưỡng hoặc chi phí chạm 80% ngân sách (12 USD).
- Xem biểu đồ thời gian thực tại **AWS Console → CloudWatch → Dashboards → `smart-lms-operations`**.
- Xem nhật ký ứng dụng và Nginx tập trung tại **CloudWatch → Log groups → `/smart-lms/backend`**.

**2. Thu hồi sạch tài nguyên khi kết thúc sử dụng (Dừng tính phí):**

```powershell
# 1. Lấy tên DB Instance từ RDS Endpoint và tắt khóa chống xóa nhầm
$DbInstanceId = ($DbEndpoint -split '\.')[0]

aws rds modify-db-instance `
  --profile smart-lms --region ap-southeast-2 `
  --db-instance-identifier $DbInstanceId `
  --no-deletion-protection --apply-immediately

# 2. Xóa toàn bộ Stack CloudFormation (EC2, RDS, Elastic IP, VPC Link, API Gateway...)
aws cloudformation delete-stack `
  --profile smart-lms --region ap-southeast-2 --stack-name smart-lms

aws cloudformation wait stack-delete-complete `
  --profile smart-lms --region ap-southeast-2 --stack-name smart-lms
```

> **Lưu ý dọn dẹp bổ sung:** Hai kho S3 (`DocsBucket`, `WebBucket`), nhóm log `/smart-lms/backend` và bản chụp cuối cùng của RDS (`DeletionPolicy: Snapshot`) được cấu hình giữ lại để bảo vệ dữ liệu học tập khỏi xóa nhầm. Nếu bạn không cần giữ lại dữ liệu demo nữa, hãy xóa thủ công 2 bucket S3, bản RDS Snapshot và nhóm log trên AWS Console.

---

### Xử lý các lỗi thường gặp khi deploy AWS

| Hiện tượng / Lỗi gặp phải | Nguyên nhân | Cách khắc phục |
| :--- | :--- | :--- |
| `ExpiredToken` hoặc `session has expired` | Phiên đăng nhập AWS CLI tạm thời đã hết hạn. | Chạy lại `aws login --profile smart-lms`. |
| `Backup retention period exceeds maximum available to free tier` | Truyền `RdsBackupRetentionDays` lớn hơn `1` trên gói **Free Plan**. | Xóa stack `ROLLBACK_COMPLETE` và tạo lại với `RdsBackupRetentionDays=1`. |
| Mở URL trả về `503 Service Unavailable` ngay sau Bước 3 | Hạ tầng đã tạo xong nhưng chưa cài ứng dụng ở Bước 5. | Hoàn thành Bước 4 và Bước 5 để khởi chạy `smart-lms.service` và Nginx. |
| Mở URL báo `403 Forbidden` từ Nginx | `ORIGIN_SECRET` trong `.env` hoặc `/etc/nginx/conf.d/smart-lms.conf` chưa khớp `OriginSecretArn`. | Đọc lại giá trị từ Secrets Manager, cập nhật `.env`, chạy lại `envsubst` cho Nginx và `systemctl reload nginx`. |
| `dist/check-config.js` báo lỗi khi chạy `release.sh` | Còn giá trị giữ chỗ `REPLACE...`, dư dấu `/` cuối `PUBLIC_APP_URL`, hoặc có `?sslmode=...` trong `DATABASE_URL`. | Ghi `PUBLIC_APP_URL` chính xác không có `/` cuối; bỏ tham số SSL trên chuỗi `DATABASE_URL` vì đã bật `DB_SSL=true` và `DB_SSL_CA`. |
| Đột ngột gặp `AccessDenied` ở thao tác trước đó vẫn chạy | Project có thể bị tạm dừng do chạm Spend limit. | Kiểm tra trạng thái thanh toán tại [AWS Settings](https://settings.aws.com/) → **Billing**. |

---

## 5. Hướng dẫn sử dụng hệ thống chi tiết theo từng vai trò

Sau khi truy cập địa chỉ Website (local `http://127.0.0.1:5173` hoặc địa chỉ HTTPS AWS), giao diện tiếng Việt sẽ hiển thị thanh điều hướng bên trái (trên máy tính) hoặc nút **Mở menu** (trên điện thoại) tương ứng với quyền hạn của từng tài khoản.

### 5.1. Đăng ký, đăng nhập & bảo mật tài khoản

1. **Đăng ký mới:** Nhấn **Đăng ký**, nhập họ tên, email và mật khẩu (tối thiểu 8 ký tự gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt). Tài khoản đăng ký công khai mặc định có vai trò **Sinh viên**.
2. **Đổi mật khẩu:** Mở **Tài khoản của tôi**, nhập mật khẩu hiện tại và mật khẩu mới hai lần. Sau khi đổi thành công, hệ thống thu hồi toàn bộ phiên đăng nhập cũ trên mọi thiết bị để đảm bảo an toàn.
3. **Quản lý thiết bị đăng nhập:** Mở **Tài khoản của tôi → Thiết bị đang đăng nhập** để xem các trình duyệt đang giữ phiên và chọn đăng xuất riêng từng thiết bị hoặc **Đăng xuất mọi thiết bị**.

---

### 5.2. Hướng dẫn cho Quản trị viên (Admin)

1. Mở mục **Quản trị hệ thống** trên thanh điều hướng bên trái.
2. **Tìm kiếm và cấp quyền:** Nhập tên hoặc email người dùng vào ô tìm kiếm, sau đó chuyển đổi vai trò giữa **Sinh viên**, **Giảng viên** và **Quản trị viên**. Hệ thống tự động áp dụng quyền mới ở lần làm mới phiên kế tiếp.
   - *Lưu ý an toàn:* Hệ thống ngăn việc hạ quyền một giảng viên đang sở hữu khóa học xuống sinh viên trước khi bàn giao lại lớp.
3. **Giám sát vận hành:** Xem trạng thái sức khỏe API, kết nối cơ sở dữ liệu và hàng đợi xử lý trích xuất tài liệu PDF/DOCX.

---

### 5.3. Hướng dẫn cho Giảng viên (Teacher)

1. **Tạo và quản lý lớp học:**
   - Vào **Lớp tôi phụ trách → Tạo khóa học mới**, nhập tên học phần, mô tả và chọn chế độ **Công khai** (sinh viên tự ghi danh) hoặc **Riêng tư** (sinh viên vào lớp bằng **Mã mời**).
   - Trong thẻ **Thành viên & quyền vào lớp**, giảng viên có thể bật/tắt mã mời, đổi mã mới, đóng đăng ký hoặc gỡ thành viên. Khi kết thúc học kỳ, dùng **Tùy chọn lớp → Lưu trữ lớp** để đóng đăng ký nhưng vẫn giữ nguyên điểm số và học liệu.
2. **Biên soạn bài giảng & tải học liệu (PDF / DOCX / TXT):**
   - Trong thẻ **Bài giảng** và **Tài liệu**, thêm nội dung bài học theo chủ đề và tải tệp tài liệu (tối đa 10 MB/tệp; hỗ trợ đọc thử với tệp mẫu [`docs/sample-lesson.txt`](docs/sample-lesson.txt)).
   - Tài liệu được lưu trên kho S3 riêng tư và được tiến trình nền tự động trích xuất nội dung văn bản (khi trạng thái chuyển sang `ready`, sinh viên có thể tìm kiếm toàn văn trong mục **Tìm nội dung**).
3. **Xây dựng Ngân hàng câu hỏi:**
   - Mở thẻ **Ngân hàng câu hỏi** để soạn câu trắc nghiệm hoặc tự luận (hỗ trợ gắn **Rubric** — bảng tiêu chí chấm điểm thành phần cho câu tự luận).
   - **Nhập hàng loạt:** Nhấn **Nhập câu hỏi**, tải tệp mẫu (**JSON / Excel / CSV**), tải tệp đã điền để xem trước danh sách hợp lệ/báo lỗi theo từng dòng, rồi xác nhận tạo bản nháp và bấm **Duyệt** các câu đạt chuẩn.
4. **Tạo và công bố bài kiểm tra:**
   - Mở thẻ **Bài kiểm tra → Tạo đề mới**, chọn các câu hỏi đã duyệt, thiết lập điểm từng câu, thời lượng làm bài, lịch mở/đóng đề, bật tùy chọn **Trộn thứ tự câu hỏi / đáp án** và chế độ công bố kết quả.
   - Đề mới tạo ở trạng thái **Nháp** (sinh viên chưa nhìn thấy). Khi sẵn sàng, nhấn **Công bố** để máy chủ chốt bộ nội dung/đáp án chung; các chỉnh sửa sau đó trên ngân hàng câu hỏi không làm ảnh hưởng tới đề đã chốt. Với đề đã có sinh viên làm bài, có thể nhấn **Tạo bản sao** để tái sử dụng cho lớp hoặc kỳ sau.
5. **Giao bài tập, chấm điểm Rubric & theo dõi tiến độ lớp:**
   - Mở thẻ **Bài tập** để tạo bài tập nộp tệp kèm hạn nộp (có hỗ trợ gia hạn riêng cho từng sinh viên).
   - Mở **Bảng điểm & chấm bài** để chấm các bài tự luận/bài tập theo từng tiêu chí Rubric thành phần, chọn mẫu nhận xét nhanh và xem **Lịch sử sửa điểm** (bắt buộc nhập lý do mỗi khi điều chỉnh điểm đã chấm).
   - Mở thẻ **Tiến độ học tập** để xem tỷ lệ hoàn thành bài giảng, số bài kiểm tra đã nộp của từng sinh viên và nhấn **Xuất CSV** lưu báo cáo lớp.

---

### 5.4. Hướng dẫn cho Sinh viên (Student)

1. **Ghi danh khóa học:**
   - Vào **Khám phá khóa học** để tìm và tham gia các lớp công khai, hoặc nhập **Mã mời** do giảng viên cung cấp đối với lớp riêng tư.
2. **Học bài giảng, đọc PDF trực tuyến & ghi chú:**
   - Mở lớp học tại **Khóa học của tôi**, đọc bài giảng và nhấn **Đánh dấu hoàn thành** để cập nhật tiến độ.
   - Mở mục **Tài liệu** để đọc trực tiếp giáo trình PDF ngay trên trình duyệt (tải an toàn từ S3 qua Presigned URL). Trình đọc tự ghi nhớ số trang đang xem dở để lần sau mở lại đúng trang cũ.
   - Sử dụng **Ghi chú cá nhân** để lưu ý quan trọng theo từng bài và khu vực **Hỏi đáp** để đặt câu hỏi trực tiếp cho giảng viên.
3. **Làm bài kiểm tra trực tuyến:**
   - Vào **Lịch học & hạn nộp** (có nút xuất tệp `.ics` vào lịch cá nhân) hoặc mở thẻ **Bài kiểm tra** trong lớp, nhấn **Bắt đầu / tiếp tục làm bài**.
   - Mỗi sinh viên nhận một thứ tự câu hỏi và đáp án riêng (giữ nguyên khi tải lại trang). Đồng hồ đếm ngược đồng bộ trực tiếp với giờ máy chủ; sau mỗi thao tác chọn/nhập câu trả lời, hệ thống gửi lưu về cơ sở dữ liệu và hiển thị **“Đã lưu trên máy chủ”** để tránh mất bài khi rớt mạng.
4. **Xem kết quả & tự ôn tập:**
   - Sau khi nộp bài và đến thời điểm công bố kết quả, mở lại bài làm để xem điểm chi tiết, đáp án đúng, lời giải thích và nhận xét của giảng viên (có thể gửi **Yêu cầu xem lại điểm** nếu cần phúc khảo).
   - Mở **Sổ câu sai** để luyện lại các câu trắc nghiệm đã làm sai (không ảnh hưởng điểm gốc) và xem **Lộ trình học tập** gợi ý các chủ đề cần ôn thêm.

---

## 6. Kiểm thử chất lượng mã nguồn

```powershell
npm run build
npm test

# Khi ứng dụng local đang chạy (npm run dev):
npm run test:integration
```

---

## 7. Cấu trúc thư mục & Tài liệu chi tiết

```text
smart-lms/
├── backend/       # Mã nguồn NestJS API, TypeORM migrations (46 bảng), seed local & unit tests
├── frontend/      # Giao diện React + Vite tiếng Việt, trình đọc PDF
├── deploy/        # CloudFormation (aws-apigw-stack.yml), release.sh, systemd, Nginx, SQL tạo Admin
├── scripts/       # Runner local, kiểm thử tích hợp, kiểm tra khói AWS (aws-smoke.mjs)
└── docs/          # Tài liệu nghiệp vụ, hướng dẫn chi tiết theo vai trò, sao lưu và vận hành
```

- Tài liệu kiến trúc & vận hành AWS chi tiết: [`docs/aws-deployment.md`](docs/aws-deployment.md)
- Hướng dẫn sử dụng đầy đủ theo từng vai trò: [`docs/user-guide.md`](docs/user-guide.md)
- Kịch bản chạy demo 10 phút trên máy cá nhân: [`docs/demo.md`](docs/demo.md)
- Quy trình sao lưu và diễn tập khôi phục dữ liệu: [`docs/backup.md`](docs/backup.md)
