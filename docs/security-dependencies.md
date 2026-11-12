# Kiểm tra thư viện — 12/11/2026

Trước cập nhật, backend có ba cảnh báo moderate trong chuỗi TypeORM → glob → minimatch. Hai lỗi gốc là [glob: dừng duyệt tệp khi AbortSignal bị hủy](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) và [minimatch: khuếch đại chi phí xử lý mẫu](https://github.com/advisories/GHSA-g3hv-75wg-m249); cảnh báo TypeORM phát sinh qua phụ thuộc.

Giữ TypeORM 0.3.31 trong lockfile. Override chỉ chuỗi glob dưới TypeORM sang `glob 14.0.2` và `minimatch 11.0.1`, là các bản đã vá theo thông báo nhà phát hành. Không tắt hoặc bỏ qua cảnh báo trong audit.

Override vượt phiên bản chính của thư viện phụ thuộc, vì vậy có kiểm tra tương thích thực tế: TypeORM nạp class/migration và JSON qua glob ở thư mục lồng nhau, tên Unicode, đường dẫn có khoảng trắng, bỏ qua `.d.ts` và xử lý mẫu không khớp. Các luồng database/API/giao diện được kiểm tra tiếp trong CI. Khi TypeORM cập nhật trực tiếp tới chuỗi phụ thuộc đã vá, rà lại để gỡ override thừa.

Kết quả cục bộ: `npm audit` backend, gồm dependencies phát triển, báo 0 cảnh báo; `npm audit --omit=dev` cũng báo 0. Build đạt, 106 unit tests và ba hành trình giao diện đạt. CI xác nhận toàn bộ trên bản cài sạch: [run 43155151073](https://github.com/thedau/smart-lms/actions/runs/43155151073). Kết quả chi tiết tại [verification.md](verification.md).

```sh
npm audit --prefix backend --omit=dev --audit-level=moderate
npm ls glob minimatch typeorm --prefix backend
npm test
npm run build
```

CI chặn cảnh báo runtime mức moderate trở lên. Kết quả audit phụ thuộc dữ liệu cảnh báo của registry tại thời điểm chạy; không đồng nghĩa ứng dụng không còn mọi loại lỗi bảo mật.
