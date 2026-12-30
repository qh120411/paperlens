"""Bài mẫu tự tạo và bản dịch có sẵn dùng cho chế độ đọc thử."""

import fitz

DEMO_PAGES = [
    [
        ("PaperLens / Research reading demo", "PaperLens / Bản đọc thử nghiên cứu", 12),
        ("Knowledge Distillation for Multi-view Sign Recognition", "Chưng cất tri thức cho nhận dạng ngôn ngữ ký hiệu đa góc nhìn", 24),
        ("An original sample text for testing PaperLens", "Văn bản minh họa tự biên soạn để kiểm thử PaperLens", 10),
        ("Abstract", "Tóm tắt", 15),
        ("A multi-view teacher network observes a sign from several camera viewpoints. A smaller student network learns to recognize the same sign from one viewpoint, using supervision from the teacher.", "Mạng giáo viên đa góc nhìn quan sát một ký hiệu từ nhiều vị trí camera. Mạng học sinh nhỏ hơn học cách nhận dạng cùng ký hiệu chỉ từ một góc nhìn, dựa trên tín hiệu giám sát từ mạng giáo viên.", 11),
        ("Knowledge distillation transfers useful information through soft targets. Unlike hard labels, these targets preserve the teacher's uncertainty over different classes.", "Chưng cất tri thức truyền thông tin hữu ích thông qua nhãn mềm (soft targets). Khác với nhãn cứng, các nhãn này giữ lại mức độ không chắc chắn của mạng giáo viên giữa các lớp khác nhau.", 11),
        ("1. Motivation", "1. Động lực nghiên cứu", 15),
        ("A single camera is easier to deploy, but it may hide important hand movements. Information learned from multiple views can help the student build more robust representations.", "Một camera đơn dễ triển khai hơn, nhưng có thể che khuất các chuyển động tay quan trọng. Thông tin học từ nhiều góc nhìn có thể giúp mạng học sinh xây dựng biểu diễn đặc trưng vững hơn.", 11),
        ("The research goal is to compare a supervised student against a distilled student under identical evaluation conditions. This controls for differences in the data split and model architecture.", "Mục tiêu nghiên cứu là so sánh mạng học sinh học có giám sát với mạng học sinh được chưng cất tri thức trong cùng điều kiện đánh giá. Điều này giúp kiểm soát sự khác biệt về cách chia dữ liệu và kiến trúc mô hình.", 11),
    ],
    [
        ("2. Method", "2. Phương pháp", 17),
        ("The teacher receives synchronized frames from multiple cameras. Its output is a probability distribution over the sign vocabulary.", "Mạng giáo viên nhận các khung hình đồng bộ từ nhiều camera. Đầu ra của nó là phân phối xác suất trên tập từ vựng ký hiệu.", 11),
        ("A temperature parameter controls the softness of the predicted distribution. The student is trained with a combination of classification loss and distillation loss.", "Tham số nhiệt độ điều khiển độ mềm của phân phối dự đoán. Mạng học sinh được huấn luyện bằng tổ hợp hàm mất mát phân loại và hàm mất mát chưng cất.", 11),
        ("The teacher remains fixed during training so that improvements can be attributed to changes in the student.", "Mạng giáo viên được giữ cố định trong quá trình huấn luyện để có thể quy các cải thiện về phía thay đổi của mạng học sinh.", 11),
        ("3. Evaluation", "3. Đánh giá", 15),
        ("Use the same train, validation, and test split for every student experiment. Report accuracy and compare the computational cost of the teacher and student.", "Sử dụng cùng cách chia tập huấn luyện, xác thực và kiểm thử cho mọi thí nghiệm với mạng học sinh. Báo cáo độ chính xác và so sánh chi phí tính toán của mạng giáo viên và mạng học sinh.", 11),
        ("A reliability controller could assign less weight to the teacher when its predictions are uncertain. This hypothesis would need to be evaluated against a vanilla distillation baseline.", "Bộ điều khiển độ tin cậy có thể gán trọng số thấp hơn cho mạng giáo viên khi dự đoán của nó không chắc chắn. Giả thuyết này cần được đánh giá so với đường cơ sở chưng cất tri thức thông thường.", 11),
    ],
]


def make_demo_pdf() -> bytes:
    pdf = fitz.open()
    for items in DEMO_PAGES:
        p = pdf.new_page(width=595, height=842)
        y = 48
        for source, _, size in items:
            height = 105 if size >= 20 else (34 if size >= 15 else (76 if len(source) > 95 else 30))
            rect = fitz.Rect(58, y, 537, y + height)
            p.insert_textbox(rect, source, fontsize=size, fontname="hebo" if size >= 15 else "helv",
                             color=(0.09, 0.14, 0.22), lineheight=1.25)
            y += height + (8 if size >= 15 else 5)
        p.draw_line(fitz.Point(58, 791), fitz.Point(537, 791), color=(.8,.84,.89), width=.8)
        p.insert_text((58, 811), f"Original demo  |  {p.number + 1}", fontsize=9, color=(.38,.44,.52))
    raw = pdf.tobytes()
    pdf.close()
    return raw


def demo_translations(pages: list[dict]) -> dict[str, str]:
    """Ghép nguyên văn PyMuPDF trích xuất với câu mẫu theo từng trang."""
    lookup = {}
    for page, samples in zip(pages, DEMO_PAGES):
        translations = {" ".join(source.split()): target for source, target, _ in samples}
        for block in page["blocks"]:
            text = " ".join(block["text"].split())
            if text in translations:
                lookup[block["id"]] = translations[text]
    return lookup
