# Kiểm tra trước triển khai AWS — 02/11/2026

> Lịch sử: kiến trúc và change set dưới đây đã được thay bằng phương án CloudFront VPC origin ngày 28/11/2026. Không execute change set này. Dùng template hiện tại và [quy trình mới](aws-deployment.md); trạng thái plan/credit ngày 02/11 không phải xác nhận hiện tại.

> Cập nhật 26/11/2026: các mục AI/embedding trong tài liệu cũ không còn áp dụng. Xem [phạm vi LMS hiện tại](core-lms.md); các luồng giảng dạy thông thường được giữ.

## Trạng thái thực tế

- Profile `smart-lms`, selected Region **ap-southeast-2 (Sydney)**, đã xác minh danh tính qua STS.
- Free Plan đang ACTIVE, còn **100 USD credit**, hết hạn plan 26/04/2027 theo Free Tier API tại thời điểm kiểm tra. Xem trạng thái chi tiêu tại **AWS Settings → Billing**.
- Change set `preflight-20261102-sydney` của stack `smart-lms`: **CREATE_COMPLETE / AVAILABLE**, 33 thao tác Add, chưa execute. Stack chỉ là bản ghi `REVIEW_IN_PROGRESS`; chưa có EC2, RDS hoặc bucket ứng dụng được cấp phát.
- [Mở change set trong AWS Console](https://ap-southeast-2.console.aws.amazon.com/cloudformation/home?region=ap-southeast-2#/changesets/description?changeSetId=arn%3Aaws%3Acloudformation%3Aap-southeast-2%3A171180524957%3AchangeSet%2Fpreflight-20261102-sydney%2F7a904fe1-7b9d-467e-a0c4-6306e54965d3&stackId=smart-lms).
- Template SHA-256: `7F19B35F45D3E896A149F524D9951286FF78604832C6464D826B8108764C5D98`. Nếu sửa template, tạo change set mới và kiểm tra lại; không execute bản cũ rồi giả định có thay đổi mới.

## Các kiểm tra đã đạt

| Lớp kiểm tra | Kết quả |
|---|---|
| cfn-lint 1.58.0, schema Sydney | 0 lỗi, 0 cảnh báo |
| cfn-guard 3.2.1 | 3 quy tắc AWS đạt, không suppression |
| CloudFormation ValidateTemplate | Hợp lệ; cần CAPABILITY_IAM |
| CloudFormation CreateChangeSet + DescribeEvents | Succeeded; không có VALIDATION_ERROR |
| Backend unit tests | 28/28 |
| Backend/frontend build | Đạt |
| Reindex trên PostgreSQL/pgvector tạm | 8/8 |

Ba quy tắc Guard: `RDS_INSTANCE_PUBLIC_ACCESS_CHECK`, `S3_BUCKET_PUBLIC_READ_PROHIBITED`, `S3_BUCKET_SERVER_SIDE_ENCRYPTION_ENABLED`; không phải chứng nhận toàn bộ tuân thủ. Nguồn: [AWS Guard Rules Registry](https://github.com/aws-cloudformation/aws-guard-rules-registry/tree/7f7340c26ae5d5e8874651dbffeb12e0e9f505b6). Binary Guard và bản sao quy tắc nằm trong `.data/guard-tools/`, không thay đổi PATH hệ thống.

Chưa có CloudTrail trail riêng tại Sydney khi kiểm tra; chưa xác minh lưu audit dài hạn. Service preflight không thay thế kiểm thử runtime, kiểm tra IAM khi cấp phát, kết nối RDS hoặc S3 thật.

## Chi phí cơ sở

Tra AWS Price List API ngày 02/11/2026, giá USD on-demand tại Sydney. Tính bằng script, giả định chạy 730 giờ/tháng:

| Thành phần | Đơn giá | USD/tháng |
|---|---|---:|
| EC2 Linux t3.small | 0,0264/giờ | 19,27 |
| RDS PostgreSQL db.t3.micro Single-AZ | 0,028/giờ | 20,44 |
| EBS gp3 20 GB | 0,096/GB-tháng | 1,92 |
| RDS gp3 20 GB | 0,138/GB-tháng | 2,76 |
| Một public IPv4/EIP | 0,005/giờ | 3,65 |
| **Tổng cơ sở** | | **48,04** |

Chưa gồm Bedrock, S3/versions, CloudFront, data transfer, CloudWatch/dashboard/alarms, Secrets Manager, backup vượt mức bao gồm, burst CPU credits, thuế hoặc ưu đãi/credit được áp dụng. Không phải giá trọn gói. Đối chiếu [AWS Pricing Calculator](https://calculator.aws/) trước khi vận hành lâu dài. Budget 15 USD/tháng là cảnh báo sớm ở ngưỡng 80%, không phải hạn mức tự dừng và thấp hơn chi phí chạy liên tục.

## Điểm còn chặn và bước kế tiếp

1. Bedrock có Nova Lite/Titan V2 tại Sydney, nhưng lần gọi thử Nova Lite bằng văn bản tổng hợp bị từ chối vì **project đang được xác minh**. AWS trả thông báo thường mất dưới 2 giờ; nếu quá thời gian này, làm theo hướng dẫn xác minh của AWS. Không đổi Region hoặc gửi dữ liệu khóa học để thử vượt lỗi.
2. Truy vấn IAM GitHub OIDC bị SCP từ chối. `EnableGitHubDeploy=false` loại bỏ phụ thuộc này cho lần triển khai đầu; không thay đổi SCP/RCP của AWS. Bật CI deploy chỉ khi project cho phép.
3. CloudFront → EC2 hiện là HTTP được giới hạn bằng prefix list và origin secret. Cần hoàn thiện HTTPS ở origin trước khi chuyển dữ liệu thực hoặc traffic đăng nhập.
4. Khi được chủ dự án xác nhận execute change set, cấp phát hạ tầng, cấu hình runtime riêng, kiểm tra Node.js/RDS/S3/Bedrock, rồi mới thực hiện quy trình [chuyển dữ liệu](aws-migration.md). Chưa sửa Neon, Supabase, website cũ hoặc chạy migration apply trên dữ liệu thật.
5. Nếu không triển khai, change set và stack REVIEW_IN_PROGRESS có thể giữ để xem lại. Khi muốn dọn chúng, cần xác nhận xóa; kiểm tra trạng thái trước, không xóa nhầm stack đã chạy. Nếu triển khai, xác định rõ giữ hay dọn tài nguyên sau buổi thử để kiểm soát credit.
