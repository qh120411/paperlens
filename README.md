# PaperLens

Ứng dụng web chạy cục bộ giúp đọc tài liệu PDF nghiên cứu và dịch nhanh từng đoạn văn sang tiếng Việt theo ngữ cảnh bằng cách trỏ hoặc nhấp chuột trực tiếp trên trang PDF.

---

## Tính năng chính

### Thư viện tài liệu
- Mở một hoặc nhiều tệp PDF bằng nút **Mở PDF** hoặc kéo thả trực tiếp vào khung trống.
- Dùng ngay **Thử với bài mẫu** (dữ liệu và bản dịch minh họa sẵn, không cần API key).
- Tìm kiếm theo tên, lọc theo tiến độ dịch (*Tất cả / Đang dịch / Hoàn thành*), đánh dấu sao tài liệu quan trọng và chuyển đổi giữa dạng **lưới** / **danh sách**.
- Giao diện tự động ẩn badge `"0"`, dòng thống kê, bộ lọc và nút đổi hiển thị khi chưa có tài liệu để giữ màn hình gọn gàng.

### Trình đọc & dịch tài liệu
- **Dịch theo đoạn (mặc định):** di chuột giữ (`250 ms` / `450 ms` / `800 ms`) hoặc nhấp vào đoạn văn trên PDF để dịch ngay. Hệ thống gửi kèm ngữ cảnh gần kề (tối đa 1.000 ký tự mỗi đoạn trước/sau) để tăng độ chính xác.
- **Dịch toàn bộ bài:** dịch tuần tự từng đoạn theo thứ tự trích xuất PDF, có thể tạm dừng/tiếp tục; yêu cầu trỏ chuột luôn được ưu tiên trên luồng riêng.
- **Linh hoạt khi đọc:**
  - Kéo thả thanh chia để thay đổi chiều rộng giữa trang PDF và khung dịch.
  - Ẩn/hiện danh sách trang thumbnail (nút `Trang` hoặc phím `B`).
  - Nhảy nhanh đến số trang bất kỳ, zoom `50% – 200%` và nút đặt lại `100%`.
  - Bật/tắt chế độ **Trỏ tự dịch** và viền **Khung đoạn** trên PDF.
  - Chỉnh cỡ chữ bản dịch (`A−` / `A+`), ẩn/hiện nguyên văn.
- **Lưu & xuất dữ liệu:**
  - Lưu đoạn văn quan trọng và viết ghi chú cá nhân trong phiên (tab **Đã lưu**).
  - Sao chép bản dịch hoặc sao chép song ngữ.
  - Tìm kiếm/lọc từ khóa ngay trong danh sách bản dịch đã có.
  - Xuất kết quả ra `.md` (bản dịch), `Song ngữ (.md)`, `.txt` hoặc xuất riêng ghi chú `.md`.

### Thuật ngữ theo tài liệu

Mở PDF, chọn **Thuật ngữ** bên cạnh nút chỉnh cỡ chữ và chọn **Tạo từ PDF** trước khi bắt đầu dịch. Bước này tùy chọn. PaperLens gửi một mẫu tối đa 1.200 ký tự, ưu tiên tiêu đề, phần tóm tắt và một số đoạn trong thân bài. Model đề xuất tối đa 16 thuật ngữ xuất hiện trong mẫu. Bảng đã tạo được dùng lại khi mở cùng nội dung PDF, kể cả sau khi đổi tên tệp hay khởi động lại server.

Để bổ sung hoặc sửa thuật ngữ, nhập mỗi cặp trên một dòng rồi chọn **Lưu thay đổi**. Có thể nhập trực tiếp mà bỏ qua bước tạo bằng AI.

```text
attention = cơ chế chú ý
Transformer = Transformer
```

PaperLens ưu tiên cách dịch bạn nhập, sau đó đến bảng do AI tạo cho PDF và cuối cùng là bảng chung trong `glossary.json`. File chung là một đối tượng JSON với khóa tiếng Anh và giá trị là cách dịch. Nếu thiếu file, ứng dụng vẫn chạy. Thay đổi áp dụng cho những lượt dịch mới. Bản dịch đã lưu trong phiên vẫn được dùng lại.

Khi dịch, chỉ các thuật ngữ khớp cả từ trong đoạn cần dịch mới được đưa vào yêu cầu, bất kể chữ hoa hay thường. Mỗi lần gửi tối đa 6 cặp với tổng dữ liệu JSON tối đa 240 ký tự. Nếu không có từ khớp, ứng dụng bỏ qua phần hướng dẫn thuật ngữ. Các giới hạn này tính theo ký tự, số token còn phụ thuộc vào model và ngôn ngữ.

### Phím tắt nhanh (trong trình đọc)
| Phím | Chức năng |
| --- | --- |
| `←` / `→` | Chuyển trang trước / sau |
| `J` / `K` | Chuyển đoạn tiếp theo / trước đó |
| `B` | Ẩn / hiện thanh danh sách trang |

---

## Yêu cầu cài đặt

- **Python 3.10+** (Windows: bật tùy chọn *Add Python to PATH* khi cài).
- **Node.js** *(tùy chọn)* — chỉ cần nếu bạn muốn chạy bài kiểm thử lập lịch frontend (`tests/test_scheduler.js`).

---

## Cách chạy

### Cách 1: Chạy nhanh trên Windows
1. Mở thư mục `PaperLens`.
2. Nhấp đúp hoặc chạy `run.bat` (lần đầu sẽ tạo `.venv` và cài thư viện từ `requirements.txt`).
3. Mở trình duyệt tại `http://127.0.0.1:8000`.

### Cách 2: Chạy bằng PowerShell
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

---

## Cấu hình API

Để dùng Gemini trực tiếp, mở `.env` cạnh `app.py` (tạo từ `.env.example` nếu chưa có) và điền hai dòng sau với key và ID model của Google AI Studio.

```dotenv
TRANSLATION_API_KEY=YOUR_KEY
TRANSLATION_MODEL=YOUR_MODEL_ID
```

- Khi `TRANSLATION_BASE_URL` trống hoặc thiếu, PaperLens gửi yêu cầu trực tiếp đến Google. Khi chuyển từ 9Router sang Gemini, hãy xóa dòng URL cũ và thay cả key lẫn ID model.
- Với dịch vụ tương thích OpenAI khác, đặt `TRANSLATION_BASE_URL` theo dịch vụ. PaperLens tự thêm `/chat/completions`. Dịch vụ cục bộ có thể cho phép để trống key.
- Sau khi sửa `.env`, dừng server (`Ctrl+C`) và khởi động lại để áp dụng cấu hình.
- **Không chia sẻ hoặc commit tệp `.env` lên Git.**
- Chế độ **Thử với bài mẫu** hoạt động ngay mà không cần cấu hình `.env`.

---

## Dùng 9Router trên Linux

Nếu máy chạy PaperLens truy cập được 9Router qua localhost, đặt `TRANSLATION_BASE_URL=http://127.0.0.1:20128/v1`. PaperLens tự thêm `/chat/completions`. Điền `TRANSLATION_MODEL` theo đúng ID model hoặc tên combo trong 9Router và dùng key của 9Router cho `TRANSLATION_API_KEY` nếu router yêu cầu xác thực.

Nếu Linux là máy khác, mở PowerShell trên máy chạy PaperLens và thay `user@linux-host` bằng tài khoản và máy chủ SSH của bạn. Giữ cửa sổ này mở trong lúc dịch.

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:20128:127.0.0.1:20128 user@linux-host
```

Khởi động lại PaperLens sau khi chỉnh `.env`. Thử nhấp một đoạn trong PDF thật để kiểm tra kết nối. Bài mẫu dùng bản dịch có sẵn. Chế độ trỏ tự dịch bật mặc định và mỗi đoạn chưa có bản dịch có thể phát sinh một lượt gọi. 9Router có thể chuyển văn bản đến nhà cung cấp theo cấu hình định tuyến của bạn.

## Giới hạn hiện tại

- **Dung lượng tệp:** tối đa **25 MB** mỗi tệp PDF.
- **Số trang:** tối đa **100 trang** mỗi tệp PDF.
- **Bộ nhớ phiên:** giữ tối đa **4 paper gần nhất** trong RAM. Khi vượt giới hạn, tài liệu ít dùng gần đây nhất cùng bản dịch sẽ bị gỡ khỏi phiên. Khi tắt server, PDF và bản dịch trong RAM sẽ mất.
- **Bảng thuật ngữ riêng:** lưu trong `paperlens.sqlite3` theo SHA-256 của nội dung PDF. Giới hạn 4 tài liệu trong RAM không áp dụng cho bảng này. Dữ liệu tích lũy theo số PDF và chưa có thời hạn tự xóa. Để xóa tất cả bảng riêng, dừng server và xóa tệp SQLite. Tệp `glossary.json` chứa bảng chung.
- Chỉ hỗ trợ PDF có lớp văn bản (chưa hỗ trợ PDF scan/OCR hoặc PDF khóa mật khẩu).
- Vùng chọn hoạt động theo khối văn bản do PyMuPDF trích xuất từ PDF; bố cục bảng biểu, công thức toán học phức tạp hoặc PDF xoay trang có thể chưa tách khối hoàn hảo.
- Chưa tạo tệp PDF đầu ra giữ nguyên bố cục; kết quả dịch được xuất dưới dạng `.md` hoặc `.txt`.

---

## Cấu trúc thư mục

```text
PaperLens/
├── app.py                   # Backend FastAPI, PyMuPDF trích xuất & render trang, proxy dịch AI
├── glossary.py              # Chọn mẫu, khớp thuật ngữ và lưu bảng riêng trong SQLite
├── glossary.json            # Bảng thuật ngữ chung, tùy chọn
├── requirements.txt         # Danh sách thư viện Python
├── run.bat                  # Script khởi động nhanh trên Windows
├── .env.example             # Mẫu cấu hình biến môi trường (không chứa bí mật)
├── README.md                # Tài liệu hướng dẫn sử dụng
├── static/
│   ├── index.html           # Khung giao diện HTML ngữ nghĩa (Thư viện & Trình đọc)
│   ├── css/
│   │   ├── tokens.css       # Biến màu sắc, typography, spacing, bo góc (--accent, --tint, ...)
│   │   ├── base.css         # Reset, nút bấm, form control, toast và class dùng chung
│   │   ├── library.css      # Giao diện thư viện, khung empty kéo thả, thẻ/danh sách, footer
│   │   └── reader.css       # Giao diện trình đọc, thanh chia kéo giãn, bảng dịch và responsive
│   └── js/
│       ├── dom.js           # Helper thao tác DOM, SVG icon và tải tệp xuất
│       ├── api.js           # Wrapper gọi REST API của backend
│       └── app.js           # Quản lý state, render UI, lập lịch ưu tiên dịch và sự kiện
└── tests/
    ├── test_app.py          # Kiểm thử API backend bằng FastAPI TestClient
    └── test_scheduler.js    # Kiểm thử lập lịch ưu tiên, cache và tiến độ dịch phía frontend
```

---

## Quyền riêng tư dữ liệu

- **Tệp PDF gốc và ảnh trang chỉ được xử lý, lưu tạm trên máy chạy server.**
- **Tạo từ PDF** dùng một yêu cầu API riêng với tối đa 1.200 ký tự trích từ PDF. Chỉ mở hoặc tải tệp lên sẽ không kích hoạt yêu cầu tạo bảng. Nếu tạo thất bại, bấm thử lại sẽ phát sinh yêu cầu mới.
- Bảng AI và phần nhập riêng được lưu cục bộ dưới dạng văn bản trong SQLite. Git bỏ qua tệp này. Khi dịch, các cặp thuật ngữ khớp có thể được gửi tới nhà cung cấp cùng đoạn văn. Bảng chung `glossary.json` được quản lý bằng Git và có thể được chia sẻ cùng mã nguồn.
- Với mỗi yêu cầu dịch PDF thật, PaperLens gửi đoạn cần dịch cùng tối đa 1.000 ký tự cuối của đoạn trước và 1.000 ký tự đầu của đoạn sau đến API đã cấu hình.
- Trước khi gửi, PaperLens nối các dòng trong cùng đoạn và ghép từ bị ngắt bằng dấu gạch nối cuối dòng (ví dụ `archi-\ntecture` thành `architecture`). Dòng trống giữa các đoạn được giữ lại. Thao tác này chỉ áp dụng cho nội dung gửi đến API. Phần **Nguyên văn** và bài mẫu dùng văn bản gốc trích xuất từ PDF.
- Không sử dụng dịch vụ API bên ngoài cho tài liệu mật/nhạy cảm khi chưa được phép.
- Phiên bản hiện tại chỉ bind ở `127.0.0.1` (localhost), chưa có cơ chế đăng nhập, xác thực hay giới hạn tốc độ truy cập — không triển khai công khai ra Internet.
- Bản dịch do mô hình AI tạo ra có thể sai sót thuật ngữ, số liệu hoặc công thức; hãy luôn đối chiếu lại với bản gốc.

---

## Kiểm thử

Kiểm thử backend dùng API giả lập và thư mục tạm riêng cho dữ liệu thuật ngữ.
```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Chạy kiểm thử lập lịch frontend (cần Node.js, không gọi API ngoài):
```powershell
node tests/test_scheduler.js
```
