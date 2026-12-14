# Quan tâm cốt — web chấm công nhân sự

Trang web tĩnh dành cho GitHub Pages. Mở `index.html` để dùng trực tiếp hoặc truy cập trang Pages sau khi triển khai.

## Cách dùng

1. Vào **Nhân sự** → **Thêm nhân sự**.
2. Ở **Tổng quan**, chọn nhân sự và nhấn **Vào làm** hoặc **Ra về**. Giờ được lấy từ đồng hồ trên thiết bị tại thời điểm nhấn. Lượt vào trước 12:00 thuộc ca sáng; từ 12:00 thuộc ca chiều. Một nhân sự có thể có nhiều lượt vào/ra trong ngày.
3. Vào **Báo cáo** để xem theo tuần hoặc tháng, lọc từng nhân sự, và xuất CSV.
4. Dùng **Sao lưu dữ liệu** ở trang Nhân sự để tải tệp JSON. **Khôi phục dữ liệu** thay thế dữ liệu hiện tại bằng tệp sao lưu.

Dữ liệu được lưu trong `localStorage` của từng trình duyệt, không đồng bộ giữa các thiết bị. Xóa dữ liệu trang web trong trình duyệt sẽ xóa chấm công nếu chưa sao lưu. Để giờ chấm công chính xác, hãy bật tự động cập nhật ngày giờ trên thiết bị.

## GitHub Pages

Trong repo, mở **Settings → Pages → Build and deployment**, chọn **Deploy from a branch**, nhánh **main**, thư mục **/(root)**, rồi lưu. Địa chỉ trang sẽ là `https://cuongne7504.github.io/quanlythoigianthuc/`.
