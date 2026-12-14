# Quan tâm cốt — web chấm công nhân sự

Trang web tĩnh dành cho GitHub Pages. Mở `index.html` để dùng trực tiếp hoặc truy cập trang Pages sau khi triển khai.

## Cách dùng

1. Vào **Nhân sự** → **Thêm nhân sự**.
2. Ở **Tổng quan**, chọn nhân sự bằng ô tròn rồi nhấn nút chấm công. Nút tự đổi từ **Vào làm** sang **Ra về** theo trạng thái hiện tại. Giờ được lấy từ đồng hồ trên thiết bị tại thời điểm nhấn. Nhật ký Hôm nay hiển thị rõ từng sự kiện Vào/Ra.
3. Giờ công tính trong khung **08:00–12:00** và **13:30–17:30**, tối đa 8 giờ/ngày. Giờ vào/ra và thời gian có mặt thực tế vẫn hiển thị riêng trong báo cáo. Các lượt trong cùng ca được gộp thành một dòng.
4. Muốn ghi ngày trước, nhấn **Chấm bù / sửa ngày trước**, chọn nhân sự, ngày, giờ vào và giờ ra. Có thể sửa hoặc xóa từng lượt đã ghi trong ngày. Các khoảng giờ trùng nhau sẽ bị chặn.
5. Vào **Báo cáo** để xem theo tuần hoặc tháng, lọc từng nhân sự, và xuất CSV. File CSV có một dòng cho mỗi nhân sự mỗi ngày, gồm các giờ vào/ra thực tế buổi sáng và chiều, thời gian có mặt, giờ công, số lượt và trạng thái.
6. Dùng **Sao lưu dữ liệu** ở trang Nhân sự để tải tệp JSON. **Khôi phục dữ liệu** thay thế dữ liệu hiện tại bằng tệp sao lưu. Khi xóa một nhân sự, người đó và các lượt chấm công sẽ ẩn khỏi giao diện; dữ liệu vẫn có trong bản sao lưu.

Dữ liệu được lưu trong `localStorage` của từng trình duyệt. Đóng tab hoặc trình duyệt rồi mở lại vẫn còn dữ liệu. Dữ liệu không đồng bộ giữa các thiết bị; xóa dữ liệu trang web trong trình duyệt sẽ xóa chấm công nếu chưa sao lưu. Để giờ chấm công chính xác, hãy bật tự động cập nhật ngày giờ trên thiết bị.

## GitHub Pages

Trong repo, mở **Settings → Pages → Build and deployment**, chọn **Deploy from a branch**, nhánh **main**, thư mục **/(root)**, rồi lưu. Địa chỉ trang sẽ là `https://cuongne7504.github.io/quanlythoigianthuc/`.
