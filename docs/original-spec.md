# Mini Project Điện toán đám mây: Hệ thống quản lý học tập (LMS) thông minh trên AWS

> Tài liệu phân tích, thiết kế và triển khai cho **1 người thực hiện**, dùng **AWS Free Plan**, backend **NestJS**.
> Cập nhật: 23/10/2026. Chính sách free tier và giá AWS thay đổi thường xuyên, hãy đối chiếu lại tại mục [Tài liệu tham khảo](#16-tài-liệu-tham-khảo) trước khi triển khai.

---

## Mục lục

1. [Tổng quan đề tài](#1-tổng-quan-đề-tài)
2. [Lưu ý quan trọng về AWS Free Plan](#2-lưu-ý-quan-trọng-về-aws-free-plan)
3. [Phân tích yêu cầu](#3-phân-tích-yêu-cầu)
4. [Kiến trúc hệ thống trên AWS](#4-kiến-trúc-hệ-thống-trên-aws)
5. [Thiết kế cơ sở dữ liệu](#5-thiết-kế-cơ-sở-dữ-liệu)
6. [Thiết kế API](#6-thiết-kế-api)
7. [Thiết kế các module AI](#7-thiết-kế-các-module-ai)
8. [Cấu trúc source code](#8-cấu-trúc-source-code)
9. [Hướng dẫn triển khai từng bước](#9-hướng-dẫn-triển-khai-từng-bước)
10. [CI/CD với GitHub Actions](#10-cicd-với-github-actions)
11. [Giám sát và logging](#11-giám-sát-và-logging)
12. [Bảo mật](#12-bảo-mật)
13. [Kiểm thử và load test](#13-kiểm-thử-và-load-test)
14. [Kế hoạch 8 tuần](#14-kế-hoạch-8-tuần)
15. [Báo cáo, demo và rủi ro](#15-báo-cáo-demo-và-rủi-ro)
16. [Tài liệu tham khảo](#16-tài-liệu-tham-khảo)

---

## 1. Tổng quan đề tài

**Tên đề tài:** Xây dựng hệ thống quản lý học tập thông minh (Smart LMS) và triển khai trên nền tảng AWS.

**Mục tiêu**
- Xây dựng ứng dụng web LMS có phân quyền (Admin / Giảng viên / Sinh viên).
- Tích hợp 4 chức năng AI: sinh câu hỏi trắc nghiệm từ tài liệu, chatbot hỏi đáp theo khóa học (RAG), chấm điểm tự luận, gợi ý lộ trình học.
- Triển khai trên AWS theo hướng cloud-native: tách frontend/backend/database/storage, bảo mật bằng IAM + Security Group, giám sát bằng CloudWatch, có CI/CD.

**Điểm ăn điểm của môn học** nằm ở phần kiến trúc và triển khai cloud (mục 4, 9, 10, 11, 12), phần AI chỉ cần chạy đúng và được đóng gói gọn.

**Công nghệ đề xuất** (có thể đổi theo ngôn ngữ bạn quen)

| Lớp | Công nghệ |
|---|---|
| Frontend | React + Vite (build ra file tĩnh) |
| Backend | NestJS (TypeScript) + TypeORM (REST API, JWT, phân quyền bằng Guard) |
| Database | PostgreSQL + extension `pgvector` |
| LLM | Gọi API ngoài hoặc Amazon Bedrock (xem mục 7.0) |
| Embedding | API embedding (Bedrock/nhà cung cấp LLM), hoặc `@xenova/transformers` chạy local (xem mục 7.1) |
| Container | Docker (multi-stage build) + Docker Compose |
| CI/CD | GitHub Actions |

---

## 2. Lưu ý quan trọng về AWS Free Plan

Với tài khoản AWS tạo sau 15/07/2025, mô hình free tier là **dựa trên credit**, không còn "12 tháng miễn phí" như trước:

- Khi đăng ký nhận **100 USD credit**, làm thêm các nhiệm vụ khám phá dịch vụ để nhận thêm tối đa **100 USD** (tổng 200 USD).
- **Free plan** kéo dài tối đa **6 tháng** hoặc đến khi hết credit (cái nào đến trước). Sau đó **tài khoản bị đóng tự động** nếu không nâng cấp lên Paid plan, bạn sẽ mất tài nguyên và dữ liệu.
- Trên Free plan, chi phí phát sinh được trừ vào credit, **không trừ vào thẻ**. AWS gửi email cảnh báo khi credit còn 50%, 25%, 10%.
- Free plan **không dùng được một số dịch vụ** tiêu tốn credit rất nhanh. Hãy xem danh sách dịch vụ đủ điều kiện trong *AWS Free Tier FAQs* trước khi thiết kế.
- Credit hết hạn sau 12 tháng kể từ ngày tạo tài khoản.

**Hệ quả cho thiết kế**
1. Chọn dịch vụ **chi phí thấp, ổn định**; tránh dịch vụ tính tiền theo giờ đắt (NAT Gateway, Load Balancer, OpenSearch, Multi-AZ RDS) trừ khi bạn tính được ngân sách.
2. Lên lịch: hoàn thành và **xuất toàn bộ bằng chứng** (ảnh chụp, sơ đồ, video demo, script) trước khi hết 6 tháng.
3. Có bản dự phòng chạy local bằng `docker compose up` nếu tài khoản bị đóng hoặc hết credit.
4. Nếu cần chạy lâu hơn 6 tháng, tự quyết định nâng cấp lên Paid plan (có thể phát sinh phí thật).

> Việc dịch vụ nào đủ điều kiện trên Free plan và giá chính xác có thể thay đổi. Trước khi tạo tài nguyên, hãy kiểm tra trong console và dùng [AWS Pricing Calculator](https://calculator.aws/).

---

## 3. Phân tích yêu cầu

### 3.1. Tác nhân (Actors)

| Actor | Mô tả |
|---|---|
| Admin | Quản lý người dùng, khóa học, xem thống kê hệ thống |
| Giảng viên | Tạo khóa học, upload tài liệu, tạo/duyệt câu hỏi, tạo bài kiểm tra, chấm điểm |
| Sinh viên | Đăng ký khóa học, xem tài liệu, làm bài, hỏi chatbot, xem lộ trình |
| Hệ thống AI | Tác nhân phụ: sinh câu hỏi, trả lời, chấm điểm, gợi ý |

### 3.2. Yêu cầu chức năng

**Nhóm 1: Tài khoản và phân quyền**
- FR1: Đăng ký, đăng nhập, đăng xuất (JWT access + refresh token).
- FR2: Phân quyền theo vai trò.
- FR3: Quản lý hồ sơ cá nhân.

**Nhóm 2: Khóa học**
- FR4: Giảng viên tạo/sửa/xóa khóa học, bài giảng (có trường `topic`).
- FR5: Upload tài liệu (PDF, DOCX, TXT) lên S3.
- FR6: Sinh viên xem danh sách khóa học, đăng ký/hủy đăng ký.

**Nhóm 3: Kiểm tra đánh giá**
- FR7: Quản lý ngân hàng câu hỏi (trắc nghiệm, tự luận).
- FR8: Tạo bài kiểm tra từ ngân hàng câu hỏi (thời gian, thời hạn mở/đóng).
- FR9: Sinh viên làm bài, nộp bài, xem kết quả.
- FR10: Chấm trắc nghiệm tự động.

**Nhóm 4: Chức năng AI**
- FR11: Sinh câu hỏi trắc nghiệm từ tài liệu đã upload, giảng viên duyệt trước khi dùng.
- FR12: Chatbot hỏi đáp theo nội dung khóa học (RAG) kèm trích dẫn nguồn.
- FR13: Chấm điểm tự luận bằng AI theo rubric, giảng viên có thể sửa điểm.
- FR14: Gợi ý lộ trình học dựa trên điểm theo từng chủ đề.

**Nhóm 5: Thống kê**
- FR15: Dashboard tiến độ sinh viên; thống kê điểm theo khóa học cho giảng viên.

### 3.3. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đáp ứng trên cloud |
|---|---|---|
| NFR1 | Bảo mật | HTTPS, IAM role tối thiểu quyền, Security Group, mật khẩu băm bcrypt, secrets không hard-code |
| NFR2 | Sẵn sàng | Health check, restart policy Docker, RDS backup tự động |
| NFR3 | Hiệu năng | CloudFront cache file tĩnh; AI chạy bất đồng bộ |
| NFR4 | Khả năng mở rộng | Kiến trúc stateless backend, file ở S3, DB tách riêng (sẵn sàng thêm ALB + Auto Scaling) |
| NFR5 | Quan sát | CloudWatch Logs, Metrics, Alarm |
| NFR6 | Chi phí | Budget alert, tắt tài nguyên khi không dùng |

### 3.4. Danh sách Use Case

| ID | Use case | Actor |
|---|---|---|
| UC01 | Đăng nhập / đăng ký | Tất cả |
| UC02 | Quản lý người dùng | Admin |
| UC03 | Quản lý khóa học | Giảng viên |
| UC04 | Upload tài liệu | Giảng viên |
| UC05 | Sinh câu hỏi bằng AI | Giảng viên |
| UC06 | Duyệt / chỉnh sửa câu hỏi | Giảng viên |
| UC07 | Tạo bài kiểm tra | Giảng viên |
| UC08 | Đăng ký khóa học | Sinh viên |
| UC09 | Làm bài kiểm tra | Sinh viên |
| UC10 | Xem kết quả và phản hồi | Sinh viên |
| UC11 | Hỏi đáp với chatbot | Sinh viên |
| UC12 | Chấm tự luận (AI + giảng viên xác nhận) | Giảng viên, AI |
| UC13 | Xem gợi ý lộ trình học | Sinh viên |
| UC14 | Xem thống kê | Giảng viên, Admin |

Bạn nên vẽ **Use Case Diagram** (draw.io / StarUML) và viết **mô tả chi tiết** cho ít nhất 5 use case chính (UC05, UC09, UC11, UC12, UC13) gồm: tiền điều kiện, luồng chính, luồng thay thế, hậu điều kiện.

### 3.5. Sơ đồ tuần tự gợi ý (vẽ trong báo cáo)

**UC05: Sinh câu hỏi từ tài liệu**

```mermaid
sequenceDiagram
    actor GV as Giảng viên
    participant FE as Frontend
    participant API as Backend API
    participant S3 as Amazon S3
    participant DB as PostgreSQL
    participant LLM as LLM Service

    GV->>FE: Upload PDF
    FE->>API: POST /documents (multipart)
    API->>S3: Lưu file
    API->>API: Trích văn bản, chia đoạn, embedding
    API->>DB: Lưu document_chunks
    API-->>FE: 201 Created
    GV->>FE: Yêu cầu sinh 10 câu hỏi
    FE->>API: POST /ai/quiz-jobs
    API->>DB: Tạo ai_job (pending)
    API-->>FE: 202 + job_id
    API->>LLM: Prompt + nội dung đoạn
    LLM-->>API: JSON câu hỏi
    API->>DB: Lưu questions (status=draft), job=done
    FE->>API: GET /ai/jobs/{id} (polling)
    API-->>FE: Danh sách câu hỏi nháp
    GV->>FE: Duyệt, sửa, phê duyệt
```

---

## 4. Kiến trúc hệ thống trên AWS

### 4.1. Sơ đồ tổng thể (phương án chính, tiết kiệm credit)

```mermaid
flowchart TB
    U[Người dùng] -->|HTTPS| CF[Amazon CloudFront]
    CF -->|"/* (OAC)"| S3W[(S3: frontend build)]
    CF -->|"/api/* (HTTP, giới hạn bằng prefix list)"| EC2

    subgraph VPC[VPC 10.0.0.0/16]
        subgraph PUB[Public subnet]
            EC2["EC2 (Docker Compose)<br/>nginx + NestJS"]
        end
        subgraph PRI[Private subnets]
            RDS[("RDS PostgreSQL<br/>+ pgvector")]
        end
        EC2 -->|5432, SG-to-SG| RDS
    end

    EC2 -->|IAM Role| S3D[(S3: tài liệu upload)]
    EC2 -->|HTTPS| LLM["LLM API / Amazon Bedrock"]
    EC2 -.->|logs, metrics| CW[CloudWatch]
    GH[GitHub Actions] -->|sync + invalidate| S3W
    GH -->|SSH/SSM deploy| EC2
    BUD[AWS Budgets] -.->|cảnh báo| ADMIN[Email]
```

**Tại sao thiết kế như vậy**
- **CloudFront đứng trước cả frontend lẫn API**: có HTTPS miễn phí với domain mặc định `xxxx.cloudfront.net`, không cần mua domain, không cần Load Balancer.
- **Không dùng NAT Gateway / ALB** để tránh tốn credit theo giờ. EC2 nằm ở public subnet nhưng chỉ nhận traffic từ CloudFront (qua managed prefix list).
- **RDS đặt ở private subnet**, chỉ EC2 truy cập được.
- **S3 tài liệu private**; truy cập qua IAM Role của EC2 và pre-signed URL.

### 4.2. Bảng dịch vụ AWS sử dụng

| Dịch vụ | Vai trò | Ghi chú |
|---|---|---|
| IAM | Người dùng, role cho EC2, role cho GitHub OIDC | Nguyên tắc quyền tối thiểu |
| VPC, Subnet, Route Table, IGW | Mạng riêng | 1 public subnet + 2 private subnet (RDS yêu cầu subnet group ≥ 2 AZ) |
| Security Group | Tường lửa theo instance | Xem 4.3 |
| EC2 | Chạy backend (Docker) | `t3.small` hoặc `t4g.small` (2 GB RAM) đủ chạy NestJS + nginx; nếu dùng embedding local thì không nên nhỏ hơn 2 GB |
| RDS PostgreSQL | CSDL quan hệ + vector | Single-AZ, `db.t3.micro`/`db.t4g.micro`, 20 GB gp3, bật `pgvector` |
| S3 (2 bucket) | Frontend tĩnh, tài liệu upload | Block Public Access bật cho cả hai |
| CloudFront | CDN + HTTPS | 2 origin: S3 (OAC) và EC2 |
| CloudWatch | Logs, Metrics, Alarm, Dashboard | Cài CloudWatch Agent trên EC2 |
| AWS Budgets | Cảnh báo chi phí | Đặt ngay ngày đầu |
| (Tùy chọn) Bedrock | LLM trong hệ sinh thái AWS | Kiểm tra khả năng dùng trên Free plan và giá |
| (Tùy chọn) Secrets Manager / SSM Parameter Store | Lưu secret | Parameter Store thường rẻ hơn |
| (Tùy chọn) Route 53 + ACM | Domain riêng | Chỉ khi bạn có domain |

### 4.3. Security Group

| SG | Inbound | Nguồn |
|---|---|---|
| `sg-ec2` | TCP 80 | Managed prefix list `com.amazonaws.global.cloudfront.origin-facing` |
| `sg-ec2` | TCP 22 | **IP của bạn** (hoặc dùng SSM Session Manager và không mở 22) |
| `sg-rds` | TCP 5432 | Chỉ từ `sg-ec2` |

### 4.4. Phương án nâng cao (để lấy điểm cao, cân nhắc credit)

Nếu muốn thể hiện **cân bằng tải và tự mở rộng**, có thể thêm:

- Application Load Balancer + Target Group + 2 EC2 trong Auto Scaling Group (Launch Template).
- Chạy trong **vài ngày trước demo** rồi tắt, thay vì chạy cả 6 tháng, vì ALB tính phí theo giờ.
- Hoặc dùng Terraform để dựng/hủy toàn bộ hạ tầng bằng một lệnh (`terraform apply` / `terraform destroy`), vừa là điểm cộng IaC vừa tiết kiệm credit.

### 4.5. Phương án rẻ nhất (dự phòng)

Gộp tất cả vào **1 EC2**: Docker Compose chạy `nginx`, `backend`, `postgres (pgvector)`. Bỏ RDS. Phương án này ít "cloud" hơn (DB không managed), chỉ dùng khi sắp hết credit.

### 4.6. Ước tính chi phí hàng tháng (tham khảo, **phải kiểm tra lại**)

| Hạng mục | Ước tính/tháng |
|---|---|
| EC2 t3.small + EBS 20 GB | khoảng 15-20 USD |
| Public IPv4 (EC2) | khoảng 3-4 USD |
| RDS db.t3.micro + 20 GB | khoảng 13-20 USD |
| S3 + CloudFront + CloudWatch (lưu lượng nhỏ) | dưới 2-3 USD |
| LLM API | Tùy nhà cung cấp và lượng gọi |
| **Tổng** | **khoảng 35-50 USD/tháng** |

Với 100-200 USD credit, bạn chạy liên tục được khoảng 2-5 tháng. **Hãy tắt (stop) EC2/RDS khi chưa cần** và chỉ chạy đầy đủ trong giai đoạn demo. Các con số trên chỉ là ước tính, hãy dùng AWS Pricing Calculator cho vùng (region) bạn chọn.

---

## 5. Thiết kế cơ sở dữ liệu

### 5.1. ERD

```mermaid
erDiagram
    USERS ||--o{ COURSES : "teacher_id"
    USERS ||--o{ ENROLLMENTS : "student_id"
    COURSES ||--o{ ENROLLMENTS : has
    COURSES ||--o{ LESSONS : has
    COURSES ||--o{ DOCUMENTS : has
    DOCUMENTS ||--o{ DOCUMENT_CHUNKS : split_into
    COURSES ||--o{ QUESTIONS : has
    COURSES ||--o{ EXAMS : has
    EXAMS ||--o{ EXAM_QUESTIONS : contains
    QUESTIONS ||--o{ EXAM_QUESTIONS : used_in
    EXAMS ||--o{ SUBMISSIONS : receives
    USERS ||--o{ SUBMISSIONS : makes
    SUBMISSIONS ||--o{ ANSWERS : has
    QUESTIONS ||--o{ ANSWERS : answered
    USERS ||--o{ CHAT_SESSIONS : opens
    COURSES ||--o{ CHAT_SESSIONS : about
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : has
    USERS ||--o{ LEARNING_PATHS : gets
    USERS ||--o{ AI_JOBS : requests

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        string role "admin|teacher|student"
        timestamp created_at
    }
    COURSES {
        uuid id PK
        string title
        text description
        uuid teacher_id FK
        timestamp created_at
    }
    LESSONS {
        uuid id PK
        uuid course_id FK
        string title
        text content
        string topic
        int order_no
    }
    DOCUMENTS {
        uuid id PK
        uuid course_id FK
        string filename
        string s3_key
        string status "uploaded|processing|ready|failed"
        timestamp created_at
    }
    DOCUMENT_CHUNKS {
        uuid id PK
        uuid document_id FK
        int chunk_index
        text content
        vector embedding "1024 chiều (theo model)"
    }
    QUESTIONS {
        uuid id PK
        uuid course_id FK
        uuid document_id FK "nullable"
        string type "mcq|essay"
        string topic
        text content
        jsonb options
        string correct_answer
        text rubric
        text explanation
        string status "draft|approved"
        boolean ai_generated
    }
    EXAMS {
        uuid id PK
        uuid course_id FK
        string title
        int duration_min
        timestamp open_at
        timestamp close_at
    }
    EXAM_QUESTIONS {
        uuid exam_id FK
        uuid question_id FK
        float points
    }
    SUBMISSIONS {
        uuid id PK
        uuid exam_id FK
        uuid student_id FK
        timestamp started_at
        timestamp submitted_at
        float total_score
    }
    ANSWERS {
        uuid id PK
        uuid submission_id FK
        uuid question_id FK
        text answer_text
        float score
        text ai_feedback
        string graded_by "auto|ai|teacher"
    }
    CHAT_SESSIONS {
        uuid id PK
        uuid user_id FK
        uuid course_id FK
        timestamp created_at
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid session_id FK
        string role "user|assistant"
        text content
        jsonb sources
        timestamp created_at
    }
    LEARNING_PATHS {
        uuid id PK
        uuid student_id FK
        uuid course_id FK
        jsonb recommendation
        timestamp created_at
    }
    AI_JOBS {
        uuid id PK
        uuid user_id FK
        string type "quiz|grade|recommend"
        string status "pending|running|done|failed"
        jsonb payload
        jsonb result
        timestamp created_at
    }
```

### 5.2. Script tạo bảng quan trọng (phần vector)

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE document_chunks (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INT  NOT NULL,
    content     TEXT NOT NULL,
    embedding   vector(1024) NOT NULL  -- đổi cho khớp số chiều của model
);

-- Index cho tìm kiếm tương đồng cosine
CREATE INDEX idx_chunks_embedding
    ON document_chunks USING hnsw (embedding vector_cosine_ops);
```

Truy vấn top-k:

```sql
SELECT c.content, d.filename, c.chunk_index,
       1 - (c.embedding <=> $1::vector) AS score
FROM document_chunks c
JOIN documents d ON d.id = c.document_id
WHERE d.course_id = $2
ORDER BY c.embedding <=> $1::vector
LIMIT 5;
```

> Trên RDS PostgreSQL, `pgvector` được hỗ trợ ở các phiên bản đủ mới. Hãy chọn phiên bản PostgreSQL mà tài liệu RDS ghi là có `pgvector`, rồi chạy `CREATE EXTENSION vector;` bằng tài khoản master (đưa lệnh này vào file migration đầu tiên của TypeORM, người chạy migration cần đủ quyền).

> Số chiều `vector(N)` phải **khớp model embedding** đang dùng (mặc định tài liệu này là 1024). Với TypeORM, cột `embedding` được tạo bằng migration viết tay (`queryRunner.query(...)`) và chỉ thao tác bằng raw SQL, xem mục 7.1.

---

## 6. Thiết kế API

Tiền tố: `/api/v1`. Xác thực bằng `Authorization: Bearer <JWT>`.

| Nhóm | Method + Endpoint | Quyền | Mô tả |
|---|---|---|---|
| Auth | `POST /auth/register` | Public | Đăng ký |
| | `POST /auth/login` | Public | Đăng nhập, trả JWT |
| | `POST /auth/refresh` | Đã đăng nhập | Làm mới token |
| | `GET /me` | Đã đăng nhập | Thông tin cá nhân |
| Users | `GET /users` | Admin | Danh sách người dùng |
| | `PATCH /users/{id}/role` | Admin | Đổi vai trò |
| Courses | `GET /courses` | Tất cả | Danh sách khóa học |
| | `POST /courses` | Teacher | Tạo khóa học |
| | `PUT /courses/{id}` | Teacher (chủ sở hữu) | Sửa |
| | `POST /courses/{id}/enroll` | Student | Đăng ký |
| Lessons | `GET/POST /courses/{id}/lessons` | Teacher/Student | Bài giảng |
| Documents | `POST /courses/{id}/documents` | Teacher | Upload (trả 202, xử lý nền) |
| | `GET /courses/{id}/documents` | Teacher/Student | Danh sách, trạng thái |
| | `GET /documents/{id}/download` | Có quyền | Trả pre-signed URL |
| Questions | `GET/POST /courses/{id}/questions` | Teacher | Ngân hàng câu hỏi |
| | `PATCH /questions/{id}` | Teacher | Sửa, đổi `status` sang `approved` |
| Exams | `POST /courses/{id}/exams` | Teacher | Tạo bài kiểm tra |
| | `POST /exams/{id}/start` | Student | Bắt đầu làm bài |
| | `POST /submissions/{id}/submit` | Student | Nộp bài |
| | `GET /submissions/{id}` | Student/Teacher | Xem kết quả |
| AI | `POST /ai/quiz-jobs` | Teacher | Tạo job sinh câu hỏi |
| | `POST /ai/grade-jobs` | Teacher | Chấm tự luận bằng AI |
| | `POST /ai/chat` | Student | Hỏi đáp RAG |
| | `GET /ai/jobs/{id}` | Chủ job | Xem trạng thái/kết quả |
| | `GET /courses/{id}/learning-path` | Student | Gợi ý lộ trình |
| Stats | `GET /courses/{id}/stats` | Teacher | Thống kê |
| Health | `GET /health` | Public | Health check cho giám sát |

**Chuẩn lỗi**: `{ "error": { "code": "FORBIDDEN", "message": "..." } }`.

> CloudFront có giới hạn thời gian chờ phản hồi từ origin (mặc định khoảng 30 giây). Vì vậy các tác vụ AI chậm (sinh câu hỏi, chấm bài) nên thiết kế **bất đồng bộ**: trả `202 + job_id`, frontend polling `GET /ai/jobs/{id}`. Riêng `/ai/chat` nên giữ phản hồi dưới 30 giây hoặc dùng streaming.

---

## 7. Thiết kế các module AI

### 7.0. Chọn LLM và lớp trừu tượng

Viết một service `LlmService` duy nhất, chọn nhà cung cấp qua biến môi trường `LLM_PROVIDER`:

| Lựa chọn | Ưu điểm | Lưu ý |
|---|---|---|
| Gọi API ngoài (Claude, Gemini, OpenAI,...) | Dễ, chất lượng tốt | Cần API key; kiểm tra gói free và giá hiện tại; lưu key trong Parameter Store / biến môi trường |
| Amazon Bedrock | Dùng IAM Role của EC2 thay API key, "đúng chất AWS" | Cần bật quyền truy cập model, **kiểm tra có dùng được trên Free plan không** và giá theo token |

```ts
// src/ai/llm.service.ts (khung gợi ý)
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private bedrock?: BedrockRuntimeClient;

  constructor(private readonly config: ConfigService) {
    if (this.provider === 'bedrock') {
      // Credentials lấy tự động từ IAM Role của EC2
      this.bedrock = new BedrockRuntimeClient({ region: this.config.get('AWS_REGION') });
    }
  }

  private get provider() {
    return this.config.get<string>('LLM_PROVIDER', 'bedrock');
  }

  async complete(system: string, user: string, maxTokens = 1500): Promise<string> {
    const started = Date.now();
    try {
      if (this.provider === 'bedrock') return await this.viaBedrock(system, user, maxTokens);
      if (this.provider === 'http') return await this.viaHttp(system, user, maxTokens);
      throw new Error(`LLM_PROVIDER không hợp lệ: ${this.provider}`);
    } finally {
      this.logger.log(JSON.stringify({ provider: this.provider, ms: Date.now() - started }));
    }
  }

  async completeJson<T = unknown>(system: string, user: string): Promise<T> {
    const text = await this.complete(
      system + '\nChỉ trả về JSON hợp lệ, không thêm văn bản hay markdown khác.',
      user,
    );
    const clean = text.trim().replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
    return JSON.parse(clean) as T; // bọc try/catch ở nơi gọi, lỗi parse => job failed
  }

  private async viaBedrock(system: string, user: string, maxTokens: number) {
    const res = await this.bedrock!.send(
      new ConverseCommand({
        modelId: this.config.getOrThrow('BEDROCK_MODEL_ID'),
        system: [{ text: system }],
        messages: [{ role: 'user', content: [{ text: user }] }],
        inferenceConfig: { maxTokens, temperature: 0.3 },
      }),
    );
    return res.output?.message?.content?.[0]?.text ?? '';
  }

  private async viaHttp(system: string, user: string, maxTokens: number): Promise<string> {
    // Gọi API của nhà cung cấp bạn chọn bằng fetch (Node 20 có sẵn).
    // Đọc URL/Key/Model từ ConfigService, đặt timeout bằng AbortSignal.timeout(25000).
    throw new Error('Chưa cài đặt provider http');
  }
}
```

Luôn **giới hạn**: số lần gọi AI mỗi người/ngày (`AI_DAILY_LIMIT_PER_USER`), độ dài input, `maxTokens`, timeout. Điều này vừa tiết kiệm tiền vừa tránh hỏng demo. Có thể dùng `@nestjs/throttler` cho giới hạn theo thời gian và đếm số lượt trong bảng `ai_jobs` cho giới hạn theo ngày.

### 7.1. Xử lý tài liệu và embedding (dùng chung cho 7.2 và 7.3)

Quy trình khi upload:

1. Lưu file gốc vào S3 (`s3://<docs-bucket>/courses/<course_id>/<uuid>-<filename>`) bằng `@aws-sdk/client-s3`.
2. Trích văn bản: PDF (`pdf-parse`), DOCX (`mammoth`), TXT (đọc trực tiếp).
3. Chia đoạn (chunk): khoảng 500-800 token (xấp xỉ 2.000-3.000 ký tự), **chồng lấp 10-15%**, cắt theo đoạn văn nếu có thể.
4. Tạo embedding qua `EmbeddingService` (chọn provider bằng `EMBEDDING_PROVIDER`).
5. Lưu vào `document_chunks` bằng raw SQL; cập nhật `documents.status = 'ready'`.

Bước 2-5 chạy **nền** sau khi trả `202` cho client, trạng thái tài liệu đi qua `uploaded → processing → ready | failed`.

**Chọn cách tạo embedding**

| `EMBEDDING_PROVIDER` | Mô tả | Số chiều | Ghi chú |
|---|---|---|---|
| `bedrock` hoặc `http` (**mặc định đề xuất**) | Gọi API embedding (ví dụ Titan Text Embeddings trên Bedrock, hoặc API của nhà cung cấp LLM) | Cấu hình được, ví dụ 1024 | Nhẹ RAM, đơn giản; tốn một ít tiền/quota |
| `local` | `@xenova/transformers` chạy model `multilingual-e5-small` ngay trong Node | 384 | Miễn phí gọi API nhưng tốn RAM, khởi động chậm; EC2 nên ≥ 2 GB |

> **Số chiều vector trong cột `embedding` phải khớp model.** Schema mặc định trong tài liệu này dùng `vector(1024)`. Nếu chọn `local` (384 chiều) hãy đổi sang `vector(384)` trước khi chạy migration. Đổi model sau khi đã có dữ liệu thì phải tạo lại toàn bộ embedding.

```ts
// src/ai/embedding.service.ts (khung gợi ý)
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';

@Injectable()
export class EmbeddingService {
  private bedrock?: BedrockRuntimeClient;
  private localPipe?: any;

  constructor(private readonly config: ConfigService) {
    if (this.provider === 'bedrock') {
      this.bedrock = new BedrockRuntimeClient({ region: this.config.get('AWS_REGION') });
    }
  }

  private get provider() {
    return this.config.get<string>('EMBEDDING_PROVIDER', 'bedrock');
  }

  /** Embedding cho đoạn tài liệu */
  async embedPassages(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (const t of texts) out.push(await this.embedOne(t, 'passage'));
    return out;
  }

  /** Embedding cho câu hỏi của người dùng */
  embedQuery(text: string): Promise<number[]> {
    return this.embedOne(text, 'query');
  }

  private async embedOne(text: string, kind: 'passage' | 'query'): Promise<number[]> {
    switch (this.provider) {
      case 'bedrock': {
        const res = await this.bedrock!.send(
          new InvokeModelCommand({
            modelId: this.config.getOrThrow('EMBEDDING_MODEL_ID'), // ví dụ model Titan embeddings
            contentType: 'application/json',
            accept: 'application/json',
            body: JSON.stringify({ inputText: text, dimensions: 1024, normalize: true }),
          }),
        );
        return JSON.parse(new TextDecoder().decode(res.body)).embedding;
      }
      case 'local': {
        if (!this.localPipe) {
          const { pipeline } = await import('@xenova/transformers');
          this.localPipe = await pipeline('feature-extraction', 'Xenova/multilingual-e5-small');
        }
        // Model E5 yêu cầu tiền tố "passage: " / "query: "
        const out = await this.localPipe(`${kind}: ${text}`, { pooling: 'mean', normalize: true });
        return Array.from(out.data as Float32Array);
      }
      default:
        throw new Error(`EMBEDDING_PROVIDER không hợp lệ: ${this.provider}`);
    }
  }
}
```

**Lưu và truy vấn vector bằng raw SQL** (TypeORM không hỗ trợ sẵn kiểu `vector`, nên entity `DocumentChunk` **không khai báo cột `embedding`**, cột này chỉ thao tác bằng SQL):

```ts
// src/documents/chunks.repository.ts (khung gợi ý)
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

const toVec = (v: number[]) => `[${v.join(',')}]`;

@Injectable()
export class ChunksRepository {
  constructor(private readonly ds: DataSource) {}

  async insert(documentId: string, index: number, content: string, embedding: number[]) {
    await this.ds.query(
      `INSERT INTO document_chunks (document_id, chunk_index, content, embedding)
       VALUES ($1, $2, $3, $4::vector)`,
      [documentId, index, content, toVec(embedding)],
    );
  }

  async search(courseId: string, queryEmbedding: number[], k = 5) {
    return this.ds.query(
      `SELECT c.content, d.filename, c.chunk_index, d.id AS document_id,
              1 - (c.embedding <=> $1::vector) AS score
       FROM document_chunks c
       JOIN documents d ON d.id = c.document_id
       WHERE d.course_id = $2 AND d.status = 'ready'
       ORDER BY c.embedding <=> $1::vector
       LIMIT $3`,
      [toVec(queryEmbedding), courseId, k],
    );
  }
}
```

**Job bất đồng bộ không cần Redis/BullMQ:** tạo bản ghi `ai_jobs` với `status='pending'`, trả `202 + job_id`, rồi xử lý nền trong service (ví dụ `setImmediate(() => this.run(jobId))`), cập nhật `running → done | failed` và lưu `result`. Khi khởi động lại ứng dụng, quét các job `running` bị bỏ dở và đánh dấu `failed` để frontend không chờ vô hạn.

### 7.2. Sinh câu hỏi trắc nghiệm (FR11)

**Luồng:** chọn tài liệu (hoặc chủ đề) → lấy các chunk → gom thành ngữ cảnh → gọi LLM → kiểm tra JSON → lưu `questions` với `status='draft'`, `ai_generated=true`.

**Prompt hệ thống gợi ý**

```
Bạn là giảng viên ra đề. Dựa HOÀN TOÀN vào nội dung được cung cấp, hãy tạo {n} câu hỏi
trắc nghiệm bằng tiếng Việt, mỗi câu có 4 phương án A-D và đúng 1 đáp án đúng.
Yêu cầu:
- Không dùng kiến thức ngoài nội dung.
- Các phương án sai phải hợp lý, không quá hiển nhiên.
- Gắn nhãn "topic" ngắn gọn cho mỗi câu.
- Có "explanation" giải thích vì sao đáp án đúng.
Trả về JSON dạng:
{"questions":[{"topic":"...","content":"...","options":{"A":"...","B":"...","C":"...","D":"..."},
"correct_answer":"B","explanation":"..."}]}
```

**Kiểm tra sau khi sinh (validation):** đủ 4 đáp án, `correct_answer` thuộc A-D, không trùng câu hỏi đã có. Câu hỏi nào lỗi thì loại. **Giảng viên phải duyệt** trước khi đưa vào bài kiểm tra.

### 7.3. Chatbot hỏi đáp theo khóa học, RAG (FR12)

```mermaid
flowchart LR
    Q[Câu hỏi sinh viên] --> E[Embedding query]
    E --> S["pgvector: top-5 chunk<br/>(lọc theo course_id)"]
    S --> P[Ghép prompt: ngữ cảnh + câu hỏi + lịch sử ngắn]
    P --> L[LLM]
    L --> A[Câu trả lời + nguồn trích dẫn]
```

**Prompt hệ thống gợi ý**

```
Bạn là trợ giảng của khóa học "{course_title}". Chỉ trả lời dựa trên phần NGỮ CẢNH bên dưới.
Nếu ngữ cảnh không đủ thông tin, hãy nói rõ "Tài liệu khóa học chưa đề cập nội dung này"
và đừng bịa. Trả lời ngắn gọn, bằng tiếng Việt, cuối câu ghi nguồn dạng [tên_file, đoạn_số].

NGỮ CẢNH:
{context}
```

Lưu `chat_messages.sources` (danh sách `document_id`, `chunk_index`, `score`) để hiển thị trích dẫn. Nếu điểm tương đồng cao nhất thấp hơn ngưỡng (ví dụ 0.3, tinh chỉnh bằng thực nghiệm), trả lời "chưa có thông tin" mà không gọi LLM.

### 7.4. Chấm điểm tự luận (FR13)

**Đầu vào:** câu hỏi, đáp án mẫu / rubric, bài làm của sinh viên, điểm tối đa.

```
Bạn là giảng viên chấm bài. Chấm bài làm theo rubric dưới đây.
- Chỉ dựa vào rubric và đáp án mẫu. Không thưởng điểm cho phần không liên quan.
- Cho điểm từng tiêu chí rồi cộng lại, không vượt quá {max_points}.
- Nhận xét ngắn gọn, chỉ ra ý còn thiếu.
Trả về JSON: {"score": số, "criteria":[{"name":"...","score":số,"comment":"..."}], "feedback":"..."}
```

Lưu vào `answers.score`, `answers.ai_feedback`, `graded_by='ai'`. Giảng viên có thể sửa điểm (khi đó `graded_by='teacher'`). Trong báo cáo, nêu rõ **AI chỉ hỗ trợ**, điểm cuối do giảng viên xác nhận.

### 7.5. Gợi ý lộ trình học (FR14)

Phần **tính toán** làm bằng luật (rule-based) để ổn định và dễ giải thích:

1. Với mỗi sinh viên, tính tỷ lệ đúng/điểm trung bình theo từng `topic` từ bảng `answers`.
2. Topic dưới 60%: mức "cần ôn lại"; 60-80%: "củng cố"; trên 80%: "đạt".
3. Với mỗi topic cần ôn, đề xuất các `lessons` cùng `topic` và 3-5 câu hỏi luyện tập chưa làm.
4. (Tùy chọn) gửi kết quả cho LLM để diễn giải thành đoạn văn khuyến nghị thân thiện.

Lưu kết quả vào `learning_paths.recommendation` (JSON), ví dụ:

```json
{
  "weak_topics": [{"topic": "Docker", "accuracy": 0.45, "level": "review"}],
  "next_lessons": ["<lesson_id_1>", "<lesson_id_2>"],
  "practice_questions": ["<q_id_1>", "<q_id_2>"],
  "summary": "Bạn nên ôn lại chủ đề Docker trước khi sang phần Kubernetes."
}
```

---

## 8. Cấu trúc source code

Backend dùng **NestJS (TypeScript)** theo kiến trúc module; ORM là **TypeORM** (migration bằng TypeORM CLI). Mỗi module gồm `controller` (nhận request), `service` (nghiệp vụ), `dto` (validate dữ liệu vào/ra) và `entities` (ánh xạ bảng).

```
smart-lms/
├── backend/
│   ├── src/
│   │   ├── main.ts                      # bootstrap: prefix api/v1, ValidationPipe, helmet, swagger
│   │   ├── app.module.ts                # import các module, đăng ký guard toàn cục
│   │   ├── config/
│   │   │   ├── configuration.ts         # đọc biến môi trường
│   │   │   └── env.validation.ts        # kiểm tra biến bắt buộc khi khởi động
│   │   ├── database/
│   │   │   ├── data-source.ts           # DataSource cho TypeORM CLI
│   │   │   └── migrations/              # file migration (có CREATE EXTENSION vector, cột embedding)
│   │   ├── common/
│   │   │   ├── decorators/              # @Roles(), @Public(), @CurrentUser()
│   │   │   ├── guards/                  # jwt-auth.guard.ts, roles.guard.ts
│   │   │   ├── filters/                 # http-exception.filter.ts (chuẩn lỗi thống nhất)
│   │   │   ├── interceptors/            # logging.interceptor.ts (request_id, latency)
│   │   │   └── enums/                   # role.enum.ts, status enums
│   │   ├── auth/                        # controller, service, jwt.strategy.ts, dto (login, register)
│   │   ├── users/                       # entity, service, controller (admin)
│   │   ├── courses/                     # courses, enrollments, lessons (entities + controllers)
│   │   ├── storage/                     # s3.service.ts (upload, pre-signed URL, delete)
│   │   ├── documents/                   # upload, document-processor.service.ts, chunks.repository.ts
│   │   ├── questions/                   # ngân hàng câu hỏi, duyệt câu hỏi AI
│   │   ├── exams/                       # exams, submissions, answers, chấm trắc nghiệm
│   │   ├── ai/
│   │   │   ├── ai.module.ts
│   │   │   ├── llm.service.ts           # lớp trừu tượng LLM (Bedrock/HTTP)
│   │   │   ├── embedding.service.ts     # embedding (Bedrock/HTTP/local)
│   │   │   ├── prompts.ts               # các prompt hệ thống (quiz, rag, grading)
│   │   │   ├── quiz.service.ts          # sinh câu hỏi (FR11)
│   │   │   ├── rag.service.ts           # chatbot RAG (FR12)
│   │   │   ├── grading.service.ts       # chấm tự luận (FR13)
│   │   │   ├── jobs.service.ts          # ai_jobs: tạo job, chạy nền, polling, giới hạn lượt
│   │   │   └── ai.controller.ts         # /ai/quiz-jobs, /ai/grade-jobs, /ai/chat, /ai/jobs/:id
│   │   ├── recommend/                   # gợi ý lộ trình (rule-based) (FR14)
│   │   ├── stats/                       # thống kê, dashboard (FR15)
│   │   └── health/                      # /health bằng @nestjs/terminus
│   ├── test/                            # e2e test (supertest)
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.build.json
│   ├── nest-cli.json
│   └── Dockerfile
├── frontend/                            # React + Vite
│   ├── src/ (pages, components, api, hooks)
│   └── package.json
├── deploy/
│   ├── docker-compose.yml
│   ├── nginx.conf
│   └── cloudwatch-agent.json
├── .github/workflows/
│   ├── frontend.yml
│   └── backend.yml
├── docs/                                # báo cáo, use case, ERD, sơ đồ kiến trúc, ảnh chụp console
├── .gitignore                           # phải có .env, node_modules, dist
└── README.md
```

### 8.1. Cài đặt thư viện

```bash
# Tạo project
npm i -g @nestjs/cli
nest new backend          # chọn npm

cd backend
# Lõi
npm i @nestjs/config @nestjs/typeorm typeorm pg class-validator class-transformer \
      @nestjs/swagger @nestjs/throttler @nestjs/terminus helmet
# Auth
npm i @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt
npm i -D @types/passport-jwt @types/bcrypt
# AWS + xử lý tài liệu
npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner @aws-sdk/client-bedrock-runtime \
      pdf-parse mammoth
npm i -D @types/multer @types/pdf-parse
# (Chỉ khi dùng EMBEDDING_PROVIDER=local)
npm i @xenova/transformers
```

Thêm vào `package.json` các script cho migration:

```json
{
  "scripts": {
    "build": "nest build",
    "start:prod": "node dist/main.js",
    "typeorm": "typeorm-ts-node-commonjs -d src/database/data-source.ts",
    "migration:generate": "npm run typeorm -- migration:generate src/database/migrations/$npm_config_name",
    "migration:run": "npm run typeorm -- migration:run",
    "migration:run:prod": "typeorm migration:run -d dist/database/data-source.js"
  }
}
```

> `typeorm` phải nằm trong `dependencies` (không phải `devDependencies`) để chạy được `migration:run:prod` trong container production. `typeorm-ts-node-commonjs` đi kèm gói `typeorm` và cần `ts-node` (có sẵn trong devDependencies khi tạo project bằng Nest CLI).

### 8.2. Các đoạn code cốt lõi

**`src/main.ts`**

```ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  // Chạy sau CloudFront và nginx nên cần tin cậy proxy để lấy đúng IP (rate limit, log)
  (app.getHttpAdapter().getInstance() as any).set('trust proxy', true);
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  if (process.env.ENABLE_SWAGGER === 'true') {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Smart LMS API').addBearerAuth().build(),
    );
    SwaggerModule.setup('api/v1/docs', app, doc);
  }

  app.enableShutdownHooks();
  await app.listen(8000, '0.0.0.0');
}
bootstrap();
```

**`src/app.module.ts` (rút gọn)**: đăng ký JWT guard và Roles guard **toàn cục**, route công khai đánh dấu bằng `@Public()`.

```ts
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'postgres',
        url: c.getOrThrow('DATABASE_URL'),
        autoLoadEntities: true,
        synchronize: false,            // KHÔNG dùng synchronize trên môi trường thật
        ssl: c.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    AuthModule, UsersModule, CoursesModule, StorageModule, DocumentsModule,
    QuestionsModule, ExamsModule, AiModule, RecommendModule, StatsModule, HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },   // bỏ qua route có @Public()
    { provide: APP_GUARD, useClass: RolesGuard },     // kiểm tra @Roles()
  ],
})
export class AppModule {}
```

**`src/common/guards/roles.guard.ts`**

```ts
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { Role } from '../enums/role.enum';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles?.length) return true;
    const { user } = ctx.switchToHttp().getRequest();
    return !!user && roles.includes(user.role);
  }
}
```

Dùng trong controller:

```ts
@Controller('courses')
export class CoursesController {
  @Post()
  @Roles(Role.Teacher)
  create(@CurrentUser() user, @Body() dto: CreateCourseDto) { /* ... */ }
}
```

> Ngoài kiểm tra vai trò, **luôn kiểm tra quyền sở hữu ở service** (giảng viên chỉ sửa khóa học của mình, sinh viên chỉ xem khóa học đã đăng ký) và lọc theo `course_id` khi gọi AI.

**Upload tài liệu (`documents.controller.ts`, rút gọn)**

```ts
@Post('courses/:id/documents')
@Roles(Role.Teacher)
@UseInterceptors(
  FileInterceptor('file', {
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ok = [
        'application/pdf',
        'text/plain',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].includes(file.mimetype);
      cb(ok ? null : new BadRequestException('Chỉ nhận PDF, DOCX, TXT'), ok);
    },
  }),
)
@HttpCode(202)
async upload(@Param('id') courseId: string, @UploadedFile() file: Express.Multer.File, @CurrentUser() user) {
  const doc = await this.documents.createAndQueue(courseId, user.id, file); // lưu S3, tạo bản ghi, xử lý nền
  return { id: doc.id, status: doc.status };
}
```

**`src/storage/s3.service.ts` (pre-signed URL tải về)**

```ts
async getDownloadUrl(key: string, expiresSec = 300) {
  return getSignedUrl(
    this.s3,
    new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    { expiresIn: expiresSec },
  );
}
```

### 8.3. Dockerfile (backend, multi-stage)

```dockerfile
# ---- build ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

# ---- runtime ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8000
CMD ["node", "dist/main.js"]
```

> Nếu dùng `@xenova/transformers` (embedding local) trên Alpine có thể gặp lỗi thư viện native; khi đó đổi base image sang `node:20-slim`. Nếu EC2 là kiến trúc ARM (`t4g`), image `node:20-alpine` đã hỗ trợ đa kiến trúc, build trực tiếp trên EC2 là đơn giản nhất.

### 8.4. docker-compose.yml (chạy trên EC2)

```yaml
services:
  backend:
    build: ../backend
    env_file: .env            # KHÔNG commit file này
    restart: unless-stopped
    expose: ["8000"]
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:8000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
    logging:
      driver: awslogs         # đẩy log thẳng lên CloudWatch (EC2 role cần quyền logs)
      options:
        awslogs-region: ap-southeast-1
        awslogs-group: /smart-lms/backend
        awslogs-create-group: "true"

  nginx:
    image: nginx:1.27-alpine
    restart: unless-stopped
    ports: ["80:80"]
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on: [backend]
```

### 8.5. nginx.conf

```nginx
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;

server {
    listen 80;
    client_max_body_size 25m;   # giới hạn upload

    location /api/ {
        limit_req zone=api burst=20 nodelay;
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
        proxy_read_timeout 60s;
    }
}
```

> Vì phía trước nginx là CloudFront nên `$remote_addr` thường là IP của CloudFront. Nếu muốn giới hạn theo IP người dùng thật, dùng module `real_ip` của nginx (đọc từ `X-Forwarded-For`) hoặc chỉ dựa vào `@nestjs/throttler` theo người dùng đã đăng nhập.

### 8.6. File `.env` mẫu (chỉ nằm trên EC2, đừng commit)

```
NODE_ENV=production
DATABASE_URL=postgresql://lms_user:<password>@<rds-endpoint>:5432/lms
DB_SSL=true
JWT_SECRET=<chuỗi ngẫu nhiên dài>
JWT_EXPIRES_IN=15m
S3_DOCS_BUCKET=smart-lms-docs-<ten-ban>
AWS_REGION=ap-southeast-1
LLM_PROVIDER=bedrock
BEDROCK_MODEL_ID=<model id bạn được cấp quyền>
EMBEDDING_PROVIDER=bedrock
EMBEDDING_MODEL_ID=<embedding model id>
AI_DAILY_LIMIT_PER_USER=30
ENABLE_SWAGGER=false
```

Credentials AWS **không** đưa vào `.env`: EC2 dùng **IAM Role** (Instance Profile); AWS SDK v3 tự lấy credentials từ role.

## 9. Hướng dẫn triển khai từng bước

> Chọn **một region** và dùng nhất quán (ví dụ `ap-southeast-1` Singapore, gần Việt Nam). Một số dịch vụ/model có thể không có ở mọi region.

### Bước 0: Tạo tài khoản và bảo vệ chi phí

1. Tạo tài khoản AWS, chọn **Free plan** (cần thẻ để đăng ký).
2. Bật **MFA** cho root account, **không dùng root để làm việc hằng ngày**.
3. Tạo **IAM user/Identity Center user** có quyền cần thiết cho bản thân.
4. Vào *Billing → Budgets*: tạo budget (ví dụ 10 USD/tháng) với cảnh báo qua email ở 50%, 80%, 100%.
5. Làm các nhiệm vụ trong widget **Explore AWS** để nhận thêm credit.

### Bước 1: Mạng (VPC)

1. Tạo VPC `10.0.0.0/16` (có thể dùng wizard "VPC and more" nhưng **tắt NAT Gateway**).
2. Subnet: `public-a` (10.0.1.0/24), `private-a` (10.0.11.0/24), `private-b` (10.0.12.0/24) ở 2 AZ khác nhau.
3. Gắn Internet Gateway; route table của public subnet có `0.0.0.0/0 → IGW`.
4. Tạo Security Group `sg-ec2`, `sg-rds` theo mục 4.3.

### Bước 2: S3

1. Bucket **frontend**: `smart-lms-web-<ten-ban>`, Block Public Access **bật**, truy cập qua CloudFront OAC.
2. Bucket **tài liệu**: `smart-lms-docs-<ten-ban>`, Block Public Access **bật**, bật mã hóa mặc định (SSE-S3), bật versioning (tùy chọn).
3. Cấu hình CORS cho bucket tài liệu nếu frontend upload trực tiếp bằng pre-signed URL.

### Bước 3: RDS PostgreSQL

1. Tạo DB subnet group từ 2 private subnet.
2. Tạo RDS PostgreSQL (phiên bản hỗ trợ `pgvector`), **Single-AZ**, instance nhỏ nhất đủ dùng, 20 GB gp3, **Public access = No**, gắn `sg-rds`.
3. Bật automated backup (retention 1-7 ngày).
4. Từ EC2, kết nối bằng `psql` và chạy `CREATE EXTENSION vector;`, tạo user/DB ứng dụng với quyền hạn chế.

### Bước 4: IAM Role cho EC2

Tạo role `lms-ec2-role` với policy tối thiểu (thay tên bucket):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::smart-lms-docs-<ten-ban>/*"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::smart-lms-docs-<ten-ban>"
    },
    {
      "Effect": "Allow",
      "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
      "Resource": "*"
    }
  ]
}
```

Gắn thêm managed policy `CloudWatchAgentServerPolicy` và `AmazonSSMManagedInstanceCore` (để dùng Session Manager). Nếu dùng Bedrock, thêm `bedrock:InvokeModel` cho đúng model ARN.

### Bước 5: EC2

1. Chạy EC2 (Amazon Linux 2023 hoặc Ubuntu LTS), loại 2 GB RAM, public subnet, gắn `sg-ec2` và `lms-ec2-role`. Chọn instance type nằm trong danh sách Free plan cho phép nếu console có cảnh báo.
2. Dùng Elastic IP hoặc DNS công khai của instance làm origin cho CloudFront (lưu ý địa chỉ IPv4 công khai có tính phí; DNS mặc định đổi khi stop/start nếu không dùng Elastic IP, nên cập nhật origin sau khi khởi động lại).
3. Cài Docker và Compose:

```bash
# Amazon Linux 2023
sudo dnf install -y docker git
sudo systemctl enable --now docker
sudo usermod -aG docker ec2-user
sudo mkdir -p /usr/local/lib/docker/cli-plugins
sudo curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-$(uname -m) \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
```

4. Clone repo, tạo `deploy/.env`, chạy `docker compose up -d --build`.
5. Chạy migration: `docker compose exec backend npm run migration:run:prod`.
6. Kiểm tra: `curl http://localhost/api/v1/health`.

### Bước 6: Build và đẩy frontend lên S3

```bash
cd frontend
npm ci && npm run build          # VITE_API_BASE=/api/v1
aws s3 sync dist/ s3://smart-lms-web-<ten-ban>/ --delete
```

### Bước 7: CloudFront

1. Tạo distribution, **Origin 1**: bucket S3 frontend, dùng **Origin Access Control (OAC)**; cập nhật bucket policy theo gợi ý của console.
2. **Origin 2**: domain public DNS của EC2, protocol **HTTP only**, cổng 80.
3. **Behaviors**
   - `Default (*)` → S3, cache policy `CachingOptimized`.
   - `/api/*` → EC2, cache policy **`CachingDisabled`**, origin request policy `AllViewerExceptHostHeader`, cho phép tất cả HTTP method.
4. Default root object: `index.html`. Thêm **Custom error response** cho mã 403/404 trả về `/index.html` với mã 200 (để React Router hoạt động).
5. Viewer protocol policy: **Redirect HTTP to HTTPS**.
6. Truy cập `https://<id>.cloudfront.net`, kiểm thử toàn bộ luồng.

### Bước 8: (Tùy chọn) Domain riêng + HTTPS

Mua/đăng ký domain, tạo chứng chỉ trong **ACM (vùng us-east-1 cho CloudFront)**, gắn Alternate domain name vào distribution, tạo bản ghi CNAME/Alias ở Route 53 hoặc nhà cung cấp DNS.

### Bước 9: Kiểm tra sau triển khai (checklist)

- [ ] Truy cập qua HTTPS, HTTP tự chuyển hướng
- [ ] Đăng ký, đăng nhập cho 3 vai trò
- [ ] Upload tài liệu lên S3 thành công, trạng thái chuyển `ready`
- [ ] Sinh câu hỏi, chatbot, chấm tự luận, gợi ý lộ trình đều chạy
- [ ] Không truy cập trực tiếp được vào EC2 port 80 từ internet (chỉ qua CloudFront)
- [ ] RDS không có public access
- [ ] Log xuất hiện trong CloudWatch, alarm hoạt động
- [ ] Budget alert đã bật

---

## 10. CI/CD với GitHub Actions

Mục tiêu: push lên nhánh `main` thì **tự động** build và deploy.

### 10.1. Xác thực AWS bằng OIDC (không lưu access key)

1. Trong IAM tạo **Identity provider** OIDC cho `token.actions.githubusercontent.com`.
2. Tạo role `github-deploy-role` cho phép `sts:AssumeRoleWithWebIdentity` với điều kiện `sub` khớp repo của bạn (`repo:<user>/<repo>:ref:refs/heads/main`).
3. Gắn policy: `s3:PutObject/DeleteObject/ListBucket` trên bucket frontend và `cloudfront:CreateInvalidation`.

### 10.2. Workflow frontend (`.github/workflows/frontend.yml`)

```yaml
name: Deploy Frontend
on:
  push:
    branches: [main]
    paths: ["frontend/**"]

permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm, cache-dependency-path: frontend/package-lock.json }
      - run: npm ci && npm run build
        working-directory: frontend
        env: { VITE_API_BASE: /api/v1 }
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}
          aws-region: ap-southeast-1
      - run: aws s3 sync frontend/dist/ s3://${{ secrets.WEB_BUCKET }}/ --delete
      - run: aws cloudfront create-invalidation --distribution-id ${{ secrets.CF_DIST_ID }} --paths "/*"
```

### 10.3. Workflow backend (`.github/workflows/backend.yml`)

Cách đơn giản: chạy lint/test/build rồi SSH vào EC2 để cập nhật.

```yaml
name: Deploy Backend
on:
  push:
    branches: [main]
    paths: ["backend/**", "deploy/**"]

jobs:
  test:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm, cache-dependency-path: backend/package-lock.json }
      - run: npm ci
      - run: npm run build
      - run: npm test -- --passWithNoTests

  deploy:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: appleboy/ssh-action@v1.2.0
        with:
          host: ${{ secrets.EC2_HOST }}
          username: ec2-user
          key: ${{ secrets.EC2_SSH_KEY }}
          script: |
            cd ~/smart-lms && git pull origin main
            cd deploy && docker compose up -d --build
            docker compose exec -T backend npm run migration:run:prod
            curl -fsS http://localhost/api/v1/health
```

> Cách này cần mở cổng 22 cho GitHub Actions; không an toàn nếu giới hạn theo IP của bạn. Phương án tốt hơn: dùng **AWS Systems Manager Run Command** (`aws ssm send-command`) với role OIDC, không cần mở cổng 22. Đây là điểm bảo mật nên nêu trong báo cáo.

---

## 11. Giám sát và logging

1. **Logs:** log driver `awslogs` của Docker đẩy log container lên CloudWatch Logs (log group `/smart-lms/backend`, retention 7-14 ngày để tiết kiệm).
2. **Metrics của EC2:** CPU, network có sẵn; cài **CloudWatch Agent** để lấy thêm RAM và disk.
3. **Alarm gợi ý** (gửi qua SNS về email):
   - EC2 CPU > 80% trong 5 phút
   - Trạng thái StatusCheckFailed của EC2
   - RDS: `FreeStorageSpace` thấp, `CPUUtilization` cao
   - CloudFront: tỷ lệ lỗi 5xx > 5%
4. **Dashboard:** gom CPU/RAM EC2, kết nối RDS, 5xx CloudFront, số request.
5. **Log ứng dụng:** ghi theo định dạng JSON, gồm `request_id`, `user_id`, `endpoint`, `latency_ms`, và riêng module AI ghi `tokens`, `provider`, `duration`.

---

## 12. Bảo mật

| Hạng mục | Biện pháp |
|---|---|
| Tài khoản AWS | MFA root, dùng IAM user/role, không commit key |
| Mạng | RDS private; EC2 chỉ nhận traffic từ CloudFront; SSH giới hạn IP hoặc dùng SSM |
| Dữ liệu | S3 Block Public Access; mã hóa S3 (SSE-S3) và RDS (encryption at rest); backup RDS |
| Truyền tải | HTTPS bắt buộc ở CloudFront |
| Ứng dụng | bcrypt băm mật khẩu, JWT có hạn, kiểm tra phân quyền ở **mọi** endpoint, validate input, giới hạn kích thước/loại file upload, rate limit (nginx) |
| AI | Chống prompt injection cơ bản: tách rõ ngữ cảnh khỏi chỉ dẫn, không cho LLM gọi hành động, giới hạn quyền truy cập dữ liệu theo `course_id` của người hỏi |
| Bí mật | Lưu trong biến môi trường trên EC2 hoặc Parameter Store; GitHub Secrets cho CI |
| Cập nhật | Cập nhật OS và image định kỳ |

---

## 13. Kiểm thử và load test

**Kiểm thử chức năng**
- Unit test: logic chấm trắc nghiệm, tính gợi ý lộ trình, validate JSON do LLM trả về.
- Integration test: API với DB thật (dùng Docker Compose cục bộ).
- Test phân quyền: sinh viên không được gọi API của giảng viên, không xem dữ liệu khóa học chưa đăng ký.

**Đánh giá chất lượng AI (nên có số liệu trong báo cáo)**
- Sinh câu hỏi: duyệt thủ công 30-50 câu, tính tỷ lệ câu dùng được.
- RAG: soạn 20-30 câu hỏi có đáp án biết trước; đo tỷ lệ truy xuất đúng đoạn trong top-5 và tỷ lệ trả lời đúng.
- Chấm tự luận: so điểm AI với điểm giảng viên chấm trên 15-20 bài, tính độ lệch trung bình.

**Load test:** dùng k6 hoặc JMeter vào endpoint không gọi LLM (đăng nhập, danh sách khóa học, làm bài).

```javascript
// loadtest.js (k6)
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "1m", target: 20 },
    { duration: "3m", target: 20 },
    { duration: "1m", target: 0 },
  ],
  thresholds: { http_req_failed: ["rate<0.01"], http_req_duration: ["p(95)<800"] },
};

export default function () {
  const res = http.get("https://<id>.cloudfront.net/api/v1/courses");
  check(res, { "status 200": (r) => r.status === 200 });
  sleep(1);
}
```

Chụp biểu đồ CloudWatch (CPU, request) trong lúc chạy để đưa vào báo cáo. Tránh load test endpoint AI vì tốn tiền gọi LLM.

---

## 14. Kế hoạch 8 tuần

| Tuần | Công việc | Sản phẩm |
|---|---|---|
| 1 | Phân tích yêu cầu, use case, ERD, kiến trúc; tạo tài khoản AWS, budget, MFA | Tài liệu phân tích thiết kế v1 |
| 2 | Backend: auth, phân quyền, khóa học, bài giảng; Dockerfile | API chạy local |
| 3 | Backend: upload tài liệu (S3), ngân hàng câu hỏi, bài kiểm tra, chấm trắc nghiệm; frontend cơ bản | Luồng làm bài hoàn chỉnh (local) |
| 4 | **Deploy lần đầu**: VPC, EC2, RDS, S3, CloudFront; frontend hoàn thiện | Hệ thống chạy trên AWS (chưa có AI) |
| 5 | AI: xử lý tài liệu + embedding, sinh câu hỏi, RAG chatbot | 2 chức năng AI chạy được |
| 6 | AI: chấm tự luận, gợi ý lộ trình; dashboard thống kê | Đủ 4 chức năng AI |
| 7 | CI/CD, CloudWatch (logs, alarm, dashboard), siết bảo mật, load test, đo chất lượng AI | Bằng chứng triển khai và số liệu |
| 8 | Hoàn thiện báo cáo, slide, quay video demo, bản dự phòng chạy local | Bộ nộp bài |

> Làm **vertical slice** sớm: deploy một phiên bản tối thiểu ngay tuần 4 rồi mới thêm AI, để tránh rủi ro triển khai dồn vào cuối kỳ.

---

## 15. Báo cáo, demo và rủi ro

### 15.1. Mục lục báo cáo gợi ý

1. Giới thiệu, mục tiêu, phạm vi
2. Khảo sát và phân tích yêu cầu (FR, NFR, actor, use case, sơ đồ tuần tự)
3. Thiết kế hệ thống (kiến trúc logic, ERD, API, thiết kế module AI)
4. **Thiết kế kiến trúc triển khai trên AWS** (sơ đồ, lý do chọn từng dịch vụ, so sánh phương án, bảng chi phí)
5. Triển khai (các bước, cấu hình, ảnh chụp console: VPC, SG, EC2, RDS, S3, CloudFront)
6. CI/CD (pipeline, ảnh chụp lần chạy thành công)
7. Giám sát và bảo mật (dashboard, alarm, chính sách IAM)
8. Kiểm thử và đánh giá (functional, load test, chất lượng AI)
9. Kết luận, hạn chế, hướng phát triển (Auto Scaling, ALB, đa AZ, IaC bằng Terraform, caching)
10. Phụ lục: source code, hướng dẫn chạy, tài khoản demo

### 15.2. Kịch bản demo (khoảng 10-12 phút)

1. (1 phút) Giới thiệu bài toán và sơ đồ kiến trúc AWS.
2. (1 phút) Cho xem AWS Console: EC2, RDS, S3, CloudFront đang chạy.
3. (3 phút) Giảng viên: tạo khóa học → upload PDF → AI sinh câu hỏi → duyệt → tạo bài kiểm tra.
4. (3 phút) Sinh viên: làm bài (có 1 câu tự luận) → xem điểm → hỏi chatbot kèm trích dẫn → xem lộ trình học.
5. (1 phút) Giảng viên xem điểm AI chấm tự luận và chỉnh sửa.
6. (2 phút) Push một thay đổi nhỏ → GitHub Actions chạy → hệ thống tự cập nhật; mở CloudWatch dashboard và alarm.
7. (1 phút) Tổng kết, chi phí, hạn chế.

### 15.3. Rủi ro và cách giảm thiểu

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Hết credit hoặc hết 6 tháng, tài khoản bị đóng | Cao | Theo dõi credit, tắt tài nguyên khi không dùng, xuất bằng chứng sớm, có bản chạy local |
| Hết quota / lỗi LLM giữa demo | Cao | Giới hạn lượt gọi, cache kết quả demo, có dữ liệu mẫu sinh trước, quay video dự phòng |
| EC2 stop/start làm đổi địa chỉ origin | Trung bình | Dùng Elastic IP hoặc cập nhật origin CloudFront sau khi khởi động |
| Embedding local tốn RAM, EC2 treo | Trung bình | Dùng API embedding (mặc định), hoặc instance 2 GB RAM trở lên nếu chạy local |
| CloudFront timeout với tác vụ AI chậm | Trung bình | Thiết kế bất đồng bộ (job + polling) |
| Lộ secret lên GitHub | Cao | `.gitignore` cho `.env`, dùng OIDC và GitHub Secrets, bật secret scanning |
| Chi phí phát sinh ngoài dự kiến | Trung bình | Budget alert, kiểm tra Cost Explorer hằng tuần, xóa tài nguyên thừa (EBS, snapshot, Elastic IP) |
| Mất mạng / sự cố khi trình bày | Trung bình | Video demo + bản local `docker compose up` |

### 15.4. Dọn dẹp sau khi nộp bài

Để tránh phát sinh phí (nếu bạn chuyển sang Paid plan hoặc vẫn còn credit): xóa CloudFront distribution, EC2, RDS (tạo snapshot cuối nếu cần), Elastic IP, EBS volume, S3 bucket, CloudWatch log group, rồi kiểm tra *Billing → Cost Explorer* ở ngày hôm sau.

---

## 16. Tài liệu tham khảo

- AWS Free Tier: https://aws.amazon.com/free
- AWS Billing: Explore AWS services with AWS Free Tier: https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier.html
- AWS Free Tier FAQs (danh sách dịch vụ đủ điều kiện trên Free plan): tìm "AWS Free Tier FAQs" trên trang chính thức
- AWS Pricing Calculator: https://calculator.aws/
- Tài liệu AWS: Amazon RDS for PostgreSQL (extension `pgvector`), Amazon CloudFront (Origin Access Control, managed prefix list), Amazon CloudWatch Agent, IAM OIDC cho GitHub Actions
- pgvector: https://github.com/pgvector/pgvector
- Model embedding `intfloat/multilingual-e5-small` trên Hugging Face
- k6: https://k6.io/docs/
- NestJS: https://docs.nestjs.com/ (Guards, Validation, Swagger, Throttler, Terminus)
- TypeORM: https://typeorm.io/ (Migrations, DataSource)
- AWS SDK for JavaScript v3: S3, Bedrock Runtime

> Mọi con số về giá và hạn mức trong tài liệu này chỉ mang tính tham khảo tại thời điểm viết. Hãy xác nhận lại trên trang chính thức của AWS trước khi triển khai.
