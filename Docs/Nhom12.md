# BusFlow · Hướng dẫn kiểm tra theo báo cáo Nhóm 12

## Cập nhật cơ sở dữ liệu

Hai migration bổ sung cự ly và các hồ sơ vận hành. Sao lưu trước khi nâng cấp cơ sở dữ liệu đã sử dụng. Chạy từ thư mục gốc sau khi cấu hình môi trường theo README.

```sh
docker compose -f BusFlow-Infra/docker-compose.yml build api
docker compose -f BusFlow-Infra/docker-compose.yml run --rm api npx prisma migrate deploy
docker compose -f BusFlow-Infra/docker-compose.yml up -d --build
```

Chỉ nạp dữ liệu mẫu trên môi trường thử. Với tuyến cũ chưa có km, mở **Tuyến đường → Chi tiết**, nhập cự ly tích lũy từ 0 tới đúng chiều dài tuyến. Khi tuyến đang chạy, chỉ điền các mốc còn thiếu, không thay đổi trạm, thời gian hoặc giá. Không lấy giá vé làm khoảng cách. Đối với tuyến hai trạm, hệ thống dùng chiều dài tuyến.

## Thử từng vai trò

| Người dùng | Thao tác | Kết quả cần quan sát |
|---|---|---|
| Hành khách | Đăng ký bằng điện thoại, chọn ghế, thanh toán thử, vào Hỗ trợ | Chỉ chọn được vé của mình. Kết quả xử lý xuất hiện trên hồ sơ. |
| CSKH | Hồ sơ vận hành → Khiếu nại | Phản hồi kèm lý do. Hồ sơ đã đóng không thể đóng lần hai. |
| Điều hành | Chọn chuyến để lập sự cố hoặc chọn tuyến và ngày để lập kế hoạch | Lãnh đạo duyệt kế hoạch. Lập kế hoạch chưa tự tạo lịch chạy. |
| Đội xe | Chọn xe và bắt đầu hoặc kết thúc bảo trì | Xe có chuyến đang chạy hoặc sắp chạy bị chặn. Xem lại lịch sử trong hồ sơ vận hành. |
| Kế toán | Ghi chi phí theo chuyến và mã chứng từ. Đối chiếu mã thanh toán hoặc mã hoàn với số tiền sao kê | Chi phí được tính theo ngày ghi nhận. Kết quả đối chiếu không tự thay đổi dòng tiền. |
| Lãnh đạo | Xem báo cáo, duyệt giá và kế hoạch | Không tự duyệt đề xuất giá của mình. Kiểm tra lý do và mức giá trước khi duyệt. |

Các chức vụ hiện có được đồng bộ sang bảng phân quyền khi thay đổi hồ sơ nhân sự. Quyền của các hồ sơ mới kiểm tra cả chức vụ và hiệu lực cấp quyền. Các API cũ tiếp tục dùng guard vai trò và chức vụ. Việc đổi chức vụ hoặc ngừng làm việc được kiểm tra lại trên API dùng JwtAuthGuard.

## Kiểm chứng báo cáo

- KT03 dùng một tập lệnh Redis cho toàn bộ các ghế và đoạn. Thời hạn giữ trực tuyến là 600 giây, khóa giao dịch tại quầy là 60 giây.
- KT09 dùng các mốc 0, 60, 100, 160 km. Ba đoạn bán 3, 3, 4 ghế trên xe 4 chỗ. Tỷ lệ toàn chuyến bằng 540 / 640 = 84,375%. Đơn chờ không được tính. Tổng hợp nhiều chuyến bằng tổng khách-km chia tổng ghế-km.
- Tỷ lệ xuất bến dùng ngưỡng 5 phút, tỷ lệ đến bến dùng ngưỡng 15 phút. Chuyến thiếu giờ thực tế không được suy đoán đúng giờ.
- Gợi ý tăng chuyến dùng đoạn có tỷ lệ cao nhất. Gợi ý giá dùng tỷ lệ có trọng số. Thiếu mốc km trung gian thì không tạo gợi ý và báo cáo hiển thị không áp dụng.

## Chạy kiểm thử

Trong BusFlow-Backend chạy `npm ci`, `npx prisma generate`, `npm test`. Với PostgreSQL, Redis, RabbitMQ và MinIO **riêng cho thử nghiệm**, chạy `npx prisma migrate deploy`, `npm run seed`, `npm run test:e2e -- --forceExit`. Không dùng cơ sở dữ liệu nghiệp vụ cho E2E.

Trong BusFlow-Frontend chạy `npm ci`, `npm run test -w @busflow/admin`, `npm run test -w @busflow/user`, `npm run build`. Trong BusFlow-Mobile chạy `flutter test`.

## Giới hạn

Đây là bản phục vụ đồ án. Thanh toán dùng sandbox. Báo cáo dùng sức chứa xe hiện tại và cự ly của tuyến, chưa có ảnh chụp cấu hình theo từng phiên bản chuyến. Cần kiểm chứng tải 100 phiên, quy trình quay lui, RTO/RPO và thiết bị thật trước khi vận hành. Màn hình hồ sơ hiển thị 100 bản ghi gần nhất mỗi loại. Không đưa dữ liệu cá nhân thật vào môi trường demo.
