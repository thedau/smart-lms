# Dịch vụ AWS cần dùng — 28/11/2026

Phương án trong `deploy/aws-stack.yml` dùng một máy Node.js, PostgreSQL riêng và HTTPS CloudFront cấp sẵn. Regional resources ở **Sydney `ap-southeast-2`**; CloudFront là dịch vụ toàn cầu. Không cần mua tên miền.

| Dịch vụ | Công dụng |
|---|---|
| **Amazon CloudFront** | URL `…cloudfront.net`, HTTPS cho người dùng, frontend/API cùng origin và kết nối VPC riêng |
| **Amazon EC2** | NestJS, workers, nginx và systemd; t3.small ban đầu |
| **EBS và Elastic IP** | Ổ đĩa EC2 mã hóa và IPv4 ổn định cho đường ra Internet |
| **Amazon RDS for PostgreSQL** | PostgreSQL 17 private, mã hóa, backup theo tham số: bootstrap Free đề xuất 1 ngày, Paid 7 ngày; deletion protection |
| **Amazon S3** | Hai bucket private cho giao diện và tài liệu/bài nộp, có versioning |
| **Amazon VPC** | Subnets/security groups, tách database, private ingress từ CloudFront |
| **AWS IAM** | Instance Profile và quyền S3/log/metrics; GitHub deploy role là tùy chọn |
| **AWS Systems Manager** | Session Manager không mở SSH và Run Command để chạy release |
| **AWS Secrets Manager** | Master secret RDS và origin secret; `.env` runtime lưu riêng với quyền hạn chế |
| **Amazon CloudWatch / Logs** | Log, CPU, RAM, ổ đĩa, trạng thái máy, dung lượng RDS, dashboard/alarms |
| **Amazon SNS** | Cảnh báo máy chủ qua email, cần xác nhận subscription |
| **AWS Budgets** | Cảnh báo chi phí; mặc định 15 USD/tháng, báo ở 80%, không tự chặn chi tiêu |
| **AWS CloudFormation** | Xem trước, tạo và cập nhật hạ tầng từ template |

CloudFormation chuẩn bị phần lớn dịch vụ; UserData/release cài các phần mềm trên EC2. Không phải 13 ứng dụng bạn cần tự cài. Không dùng Docker, Bedrock, Cognito, DynamoDB hay Kubernetes.

## Tùy chọn sau này

- **Amazon SES** nếu muốn gửi email khôi phục mật khẩu bằng AWS. Sender phải xác minh; cần xử lý sandbox/production access trước khi gửi tới người dùng bất kỳ. Chưa cấu hình gửi thật. [Hướng dẫn SES](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html).
- **AWS WAF** để thêm lọc/chống lạm dụng ở CloudFront khi mở rộng public, có phí riêng.
- **Route 53 và AWS Certificate Manager** khi có tên miền riêng và thiết kế HTTPS origin theo nhu cầu cao hơn. Chưa cần cho URL CloudFront mặc định.
- **CloudTrail trail dài hạn** khi cần lưu audit thay đổi vượt lịch sử quản trị mặc định.

Không thêm ALB/NAT Gateway trong bản hiện tại. EC2 vẫn có IPv4 để đi ra ngoài, nhưng ingress khi website bật chỉ từ nhóm CloudFront VPC. Đường CloudFront → nginx là HTTP trên VPC riêng, không phải TLS tận nginx. Yêu cầu TLS mọi chặng cần thêm origin có chứng chỉ phù hợp.

Lần thử Free ngày 29/11 bị RDS từ chối cửa sổ backup 7 ngày và đã rollback. Giá trị 1 ngày là đề xuất chuẩn bị lại, chưa phải kết quả cấp phát được xác nhận. Giữ backup bật và kiểm tra cấu hình RDS thật trước khi viết kết luận vận hành.

## Trước Execute

Đăng nhập lại profile `smart-lms`; xác nhận Region ở AWS Settings → View all projects → Overview → Additional Info → Region. Xem gói Free/Paid, credit và spend limit tại **AWS Settings → Billing**. Không mặc định mọi quyền/quota đã được cấp hoặc tự nâng lên Paid.

Chạy `scripts/aws-readiness.mjs`, xem change set mới, ước tính bằng [AWS Pricing Calculator](https://calculator.aws/) và quyết định thời gian giữ/dọn tài nguyên sau buổi thử. Danh sách dịch vụ theo gói cần đối chiếu [AWS supported services](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html). Hướng dẫn từng bước: [aws-deployment.md](aws-deployment.md).

Kiểm thử mã/template không bảo đảm quyền cấp phát hoặc vận hành trên project thật. Đợt chuẩn bị này chưa tạo tài nguyên hay chạy deploy AWS.
