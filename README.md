# PaperLens

**Đọc bài báo khoa học bằng tiếng Anh, xem bản dịch tiếng Việt khi cần.**

PaperLens là ứng dụng web chạy cục bộ dành cho người muốn tự đọc bản gốc tiếng Anh. Khi gặp thuật ngữ lạ hoặc câu khó, bạn chỉ cần trỏ hoặc nhấp vào đoạn văn trên PDF để xem bản dịch tiếng Việt ngay bên cạnh. PaperLens dùng các đoạn liền kề làm ngữ cảnh khi dịch.

Muốn thử ngay? Sau khi [chạy ứng dụng](#cách-chạy), chọn **Thử với bài mẫu** rồi trỏ vào một đoạn văn. Bài mẫu có sẵn bản dịch, không cần API key.

[Chạy ứng dụng](#cách-chạy) · [Đọc luồng code](#đọc-luồng-code) · [Tìm tệp theo chức năng](#cấu-trúc-thư-mục) · [Kiểm thử](#kiểm-thử)

---

## Tính năng chính

### Trình đọc & dịch tài liệu
- **Dịch theo đoạn (mặc định)** — Nhấp vào đoạn cần dịch hoặc dừng con trỏ trên đoạn đó trong `450 ms`. Bạn có thể đổi thời gian chờ thành `250 ms` hoặc `800 ms`, hoặc tắt **Trỏ tự dịch** nếu muốn tự chọn từng đoạn.
- **Dịch toàn bài (tùy chọn)** — PaperLens dịch lần lượt các đoạn còn lại và ưu tiên đoạn bạn đang chọn. Bạn có thể tạm dừng rồi tiếp tục bất cứ lúc nào.
- **Linh hoạt khi đọc:**
  - Kéo thả thanh chia để thay đổi chiều rộng giữa trang PDF và khung dịch.
  - Ẩn/hiện danh sách trang thumbnail (nút `Trang` hoặc phím `B`).
  - Nhảy nhanh đến số trang bất kỳ, zoom `50% – 200%` và nút đặt lại `100%`.
  - Bật/tắt viền **Khung đoạn** trên PDF.
  - Chỉnh cỡ chữ bản dịch (`A−` / `A+`), ẩn/hiện nguyên văn.
- **Lưu & xuất dữ liệu:**
  - PaperLens tự lưu từng đoạn dịch thành công trên máy. Sau F5, mở lại PDF trong thư viện. Sau khi khởi động lại server, chọn lại cùng tệp PDF để khôi phục bản dịch và tiến độ. Các đoạn đã có bản dịch mở được ngay cả khi API chưa cấu hình.
  - Lưu đoạn văn quan trọng và viết ghi chú cá nhân trong phiên (tab **Đã lưu**).
  - Sao chép bản dịch hoặc sao chép song ngữ.
  - Tìm kiếm/lọc từ khóa ngay trong danh sách bản dịch đã có.
  - Xuất kết quả ra `.md` (bản dịch), `Song ngữ (.md)`, `.txt` hoặc xuất riêng ghi chú `.md`.

### Thư viện tài liệu
- Mở một hoặc nhiều tệp PDF bằng nút **Mở PDF** hoặc kéo thả trực tiếp vào khung trống.
- Tìm kiếm theo tên, lọc theo tiến độ dịch (*Tất cả / Đang dịch / Hoàn thành*), đánh dấu sao tài liệu quan trọng và chuyển đổi giữa dạng **lưới** / **danh sách**.
- Giao diện tự động ẩn badge `"0"`, dòng thống kê, bộ lọc và nút đổi hiển thị khi chưa có tài liệu để giữ màn hình gọn gàng.

### Thuật ngữ theo tài liệu

Mở PDF, chọn **Thuật ngữ** bên cạnh nút chỉnh cỡ chữ và chọn **Tạo từ PDF** trước khi bắt đầu dịch. Bước này tùy chọn. PaperLens gửi một mẫu tối đa 1.200 ký tự, ưu tiên tiêu đề, phần tóm tắt và một số đoạn trong thân bài. Model đề xuất tối đa 16 thuật ngữ xuất hiện trong mẫu. Bảng đã tạo được dùng lại khi mở cùng nội dung PDF, kể cả sau khi đổi tên tệp hay khởi động lại server.

Để bổ sung hoặc sửa thuật ngữ, nhập mỗi cặp trên một dòng rồi chọn **Lưu thay đổi**. Có thể nhập trực tiếp mà bỏ qua bước tạo bằng AI.

```text
attention = cơ chế chú ý
Transformer = Transformer
```

PaperLens ưu tiên cách dịch bạn nhập, sau đó đến bảng do AI tạo cho PDF và cuối cùng là bảng chung trong `glossary.json`. File chung là một đối tượng JSON với khóa tiếng Anh và giá trị là cách dịch. Nếu thiếu file, ứng dụng vẫn chạy. Thay đổi áp dụng cho những lượt dịch mới. Các đoạn đã dịch vẫn dùng bản lưu khi đổi model hoặc thuật ngữ.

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
- **Bộ nhớ phiên:** giữ tối đa **4 PDF** trong RAM. Khi vượt giới hạn, tài liệu ít dùng gần đây nhất sẽ bị gỡ khỏi phiên. Tắt server sẽ giải phóng các PDF trong RAM.
- **Dữ liệu trên đĩa:** bảng thuật ngữ riêng và bản dịch lưu trong `paperlens.sqlite3`. Mỗi bản dịch được nhận diện bằng SHA-256 của tệp PDF và ID đoạn. Đổi tên tệp vẫn khôi phục được bản dịch. Chỉnh sửa hoặc xuất lại PDF có thể tạo mã SHA-256 khác. Dữ liệu tích lũy theo số tài liệu và đoạn đã dịch, chưa có giới hạn dung lượng hay thời hạn tự xóa.
- Chỉ hỗ trợ PDF có lớp văn bản (chưa hỗ trợ PDF scan/OCR hoặc PDF khóa mật khẩu).
- Vùng chọn hoạt động theo khối văn bản do PyMuPDF trích xuất từ PDF; bố cục bảng biểu, công thức toán học phức tạp hoặc PDF xoay trang có thể chưa tách khối hoàn hảo.
- Chưa tạo tệp PDF đầu ra giữ nguyên bố cục; kết quả dịch được xuất dưới dạng `.md` hoặc `.txt`.

---

## Đọc luồng code

**Phía server.** Bắt đầu từ [app.py](app.py) ở thư mục gốc. Tệp này khai báo các đường dẫn `/api/...` và gọi các mô-đun trong [backend/](backend/). [backend/config.py](backend/config.py) xác định thư mục gốc và đọc `.env`. Khi nâng cấp, bạn giữ `.env`, `glossary.json` và `paperlens.sqlite3` cạnh `app.py`.

**Phía trình duyệt.** [index.html](static/index.html) nạp các tệp JavaScript theo thứ tự ở cuối trang. Hàm `startApp()` trong [app.js](static/js/app.js) gắn sự kiện, kiểm tra cấu hình AI và tải thư viện. Các tệp JavaScript dùng chung trạng thái khai báo ở đầu `app.js`.

### Khi mở một PDF

1. **Chọn tệp.** Trong [library.js](static/js/library.js), `uploadFiles()` kiểm tra danh sách tệp rồi gọi `openDocument()`. Hàm `PaperLensAPI.uploadPdf()` trong [api.js](static/js/api.js) gửi tệp đến `POST /api/documents`.
2. **Đọc PDF.** Trong [app.py](app.py), `upload()` kiểm tra tệp và chuyển dữ liệu cho `put_document()`. Hàm này gọi [extract_pages()](backend/pdf_reader.py) để lấy văn bản, vị trí từng đoạn và ID, rồi gọi [load_translations()](backend/db.py) để lấy bản dịch đã lưu.
3. **Vẽ trang.** [activateDocument()](static/js/app.js) đưa bản dịch đã có vào `cache`. Trong [reader.js](static/js/reader.js), `renderPage()` tải ảnh trang từ server và đặt các nút trong suốt theo tọa độ `rect` của từng đoạn.

### Khi nhấp vào đoạn thứ 4 của trang 5

Đoạn này có `block_id` là `5-4`. Bắt đầu ở [selectBlock()](static/js/translation.js) nếu muốn tìm hiểu lúc nào ứng dụng gọi model.

```mermaid
flowchart TD
    A["reader.js · nhấp hoặc trỏ vào đoạn 5-4"] --> B["translation.js · selectBlock()"]
    B --> C{"Đã có trong cache trình duyệt?"}
    C -->|Có| H["panels.js · renderFocus() hiển thị bản dịch"]
    C -->|Chưa| D["pump() → runTranslation() → api.js"]
    D --> E["app.py · translate() → translate_block()"]
    E --> F{"Server có bản dịch hoặc đây là bài mẫu?"}
    F -->|Có| G["Trả bản dịch về trình duyệt"]
    F -->|Chưa| I["backend/translator.py · ghép ngữ cảnh, thuật ngữ và gọi model"]
    I -->|Thành công| J["backend/db.py · lưu bản dịch vào SQLite"]
    J --> G
    G --> K["runTranslation() cập nhật cache và tiến độ"]
    K --> H
```

Với một đoạn mới, [api.js](static/js/api.js) gửi `{"block_id":"5-4"}` đến `POST /api/documents/{doc_id}/translate`. Server tra nguyên văn từ tài liệu đang mở. Để xem chính xác nội dung gửi đến model, đọc `build_translation_message()` rồi `chat()` trong [backend/translator.py](backend/translator.py).

| Tên trong code | Dùng để làm gì? |
| --- | --- |
| `doc_id` | Tìm tài liệu trong RAM của server. Mỗi lần tải lên có một ID mới. |
| `pdf_hash` | Nhận diện cùng nội dung PDF bằng SHA-256, kể cả khi đổi tên tệp. |
| `block_id` | Xác định đoạn trong PDF. SQLite dùng cặp `pdf_hash` và `block_id` để tìm bản dịch. |
| `pending`, `urgent`, `background` | Theo dõi các đoạn đang dịch, đoạn vừa chọn cần ưu tiên và đoạn đang dịch nền. |
| `epoch` | Đổi mỗi lần mở tài liệu để phản hồi đến muộn từ PDF cũ không ghi vào PDF mới. |

Để theo dõi luồng dịch bằng trình gỡ lỗi, đặt điểm dừng ở `selectBlock()`, `translate_block()` và `renderFocus()`. Bạn có thể chạy riêng test `test_translations_survive_reopening_without_an_api` trong [tests/test_app.py](tests/test_app.py) để xem lúc nào PaperLens đọc lại bản dịch từ SQLite.

## Cấu trúc thư mục

```text
PaperLens/
├── app.py                   # Điểm vào FastAPI, quản lý phiên và điều phối yêu cầu
├── backend/
│   ├── __init__.py          # Khai báo gói Python backend
│   ├── config.py            # Xác định thư mục gốc, đọc .env và kiểm tra cấu hình AI
│   ├── pdf_reader.py        # Đọc các đoạn văn và dựng ảnh trang PDF
│   ├── translator.py        # Làm sạch văn bản, tạo prompt, gọi API của model
│   ├── demo.py              # Tạo PDF mẫu và tra bản dịch minh họa
│   ├── db.py                # Kết nối SQLite và lưu thuật ngữ, bản dịch
│   └── glossary.py          # Chọn mẫu, khớp thuật ngữ và tạo hướng dẫn dịch
├── glossary.json            # Bảng thuật ngữ chung, tùy chọn
├── paperlens.sqlite3        # Dữ liệu cục bộ, tự tạo khi lưu, Git bỏ qua
├── .env                     # Cấu hình cục bộ, Git bỏ qua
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
│       ├── api.js           # Gửi yêu cầu từ trình duyệt đến FastAPI
│       ├── app.js           # Khởi động, trạng thái chung và chuyển tài liệu
│       ├── library.js       # Tải PDF, tìm kiếm và hiển thị thư viện
│       ├── reader.js        # Vẽ trang, chọn vị trí, đổi trang và thu phóng
│       ├── translation.js   # Ưu tiên đoạn đang chọn, dịch nền và cập nhật cache
│       ├── panels.js        # Hiển thị bản dịch, ghi chú và xuất tệp
│       └── glossary.js      # Xem, tạo và sửa thuật ngữ của PDF
└── tests/
    ├── test_app.py          # Kiểm thử API backend bằng FastAPI TestClient
    └── test_scheduler.js    # Kiểm thử lập lịch ưu tiên, cache và tiến độ dịch phía frontend
```

---

## Quyền riêng tư dữ liệu

- **Tệp PDF gốc và ảnh trang chỉ được xử lý, lưu tạm trên máy chạy server.**
- SQLite lưu nội dung bản dịch dưới dạng văn bản trên máy chạy server. Người có quyền đọc tệp SQLite có thể xem các bản dịch. Bài mẫu chỉ dùng bộ nhớ phiên. Mở lại đoạn đã dịch sẽ đọc bản lưu cục bộ và bỏ qua yêu cầu dịch tới API.
- **Tạo từ PDF** dùng một yêu cầu API riêng với tối đa 1.200 ký tự trích từ PDF. Chỉ mở hoặc tải tệp lên sẽ không kích hoạt yêu cầu tạo bảng. Nếu tạo thất bại, bấm thử lại sẽ phát sinh yêu cầu mới.
- Bảng AI và phần nhập riêng được lưu cục bộ dưới dạng văn bản trong SQLite. Git bỏ qua tệp này. Khi dịch, các cặp thuật ngữ khớp có thể được gửi tới nhà cung cấp cùng đoạn văn. Bảng chung `glossary.json` được quản lý bằng Git và có thể được chia sẻ cùng mã nguồn.
- Với mỗi yêu cầu dịch PDF thật, PaperLens gửi đoạn cần dịch cùng tối đa 1.000 ký tự cuối của đoạn trước và 1.000 ký tự đầu của đoạn sau đến API đã cấu hình.
- Trước khi gửi, PaperLens nối các dòng trong cùng đoạn và ghép từ bị ngắt bằng dấu gạch nối cuối dòng (ví dụ `archi-\ntecture` thành `architecture`). Dòng trống giữa các đoạn được giữ lại. Thao tác này chỉ áp dụng cho nội dung gửi đến API. Phần **Nguyên văn** và bài mẫu dùng văn bản gốc trích xuất từ PDF.
- Không sử dụng dịch vụ API bên ngoài cho tài liệu mật/nhạy cảm khi chưa được phép.
- Phiên bản hiện tại chỉ bind ở `127.0.0.1` (localhost), chưa có cơ chế đăng nhập, xác thực hay giới hạn tốc độ truy cập — không triển khai công khai ra Internet.
- Bản dịch do mô hình AI tạo ra có thể sai sót thuật ngữ, số liệu hoặc công thức; hãy luôn đối chiếu lại với bản gốc.

---

## Xóa dữ liệu đã lưu

PaperLens dùng lại bảng `glossaries` và tự thêm bảng `translations` trong `paperlens.sqlite3` cạnh `app.py`. Để xóa **toàn bộ bản dịch và bảng thuật ngữ riêng của mọi PDF**, dừng tất cả phiên PaperLens, đóng các tab đang đọc rồi xóa `paperlens.sqlite3`. Ứng dụng tạo lại tệp khi lưu dữ liệu mới. Bạn có thể sửa riêng các thuật ngữ chung trong `glossary.json`.

## Kiểm thử

Kiểm thử backend dùng API giả lập và SQLite trong thư mục tạm, bao gồm kiểm tra đọc và cập nhật bảng thuật ngữ từ phiên bản cũ.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Chạy kiểm thử lập lịch frontend (cần Node.js, không gọi API ngoài):
```powershell
node tests/test_scheduler.js
```
