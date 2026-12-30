"use strict";

// Khung bản dịch. Mỗi tab có hàm hiển thị riêng và dùng chung bản dịch trong cache.

function bindPanelEvents() {
  $("mode-focus").onclick = () => setMode("focus");
  $("mode-full").onclick = () => setMode("full");
  $("mode-saved").onclick = () => setMode("saved");
  $("font-dec").onclick = () => setTransFontSize(transFontSize - 1);
  $("font-inc").onclick = () => setTransFontSize(transFontSize + 1);
  $("toggle-source").onclick = () => {
    showSource = !showSource;
    $("toggle-source").textContent = showSource ? "Ẩn nguyên văn" : "Hiện nguyên văn";
    renderFocus();
  };
  $("toggle-source").textContent = "Ẩn nguyên văn";
  $("bookmark-focus").onclick = () => {
    if (!selected) return;
    if (savedBlocks.has(selected)) savedBlocks.delete(selected);
    else savedBlocks.add(selected);
    renderFocus();
    renderSaved();
  };
  $("focus-note").oninput = () => {
    if (!selected) return;
    const val = $("focus-note").value;
    if (val.trim()) blockNotes.set(selected, val);
    else blockNotes.delete(selected);
    renderSaved();
  };
  $("export").onclick = exportMarkdown;
  $("export-bilingual").onclick = exportBilingual;
  $("export-txt").onclick = exportPlainText;
  $("export-saved").onclick = exportSavedNotes;
  $("full-search").oninput = renderFull;
  $("copy-focus").onclick = async () => {
    if (!cache.has(selected)) return;
    try {
      await navigator.clipboard.writeText(cache.get(selected));
      toast("Đã sao chép bản dịch.");
    } catch {
      toast("Không thể sao chép.");
    }
  };
  $("copy-bilingual").onclick = async () => {
    const b = blocks.find((item) => item.id === selected);
    if (!b || !cache.has(selected)) return;
    try {
      await navigator.clipboard.writeText(b.text + "\n\n" + cache.get(selected));
      toast("Đã sao chép nguyên văn + bản dịch.");
    } catch {
      toast("Không thể sao chép.");
    }
  };
}

function setMode(value) {
  mode = value;
  $("mode-focus").classList.toggle("active", mode === "focus");
  $("mode-full").classList.toggle("active", mode === "full");
  $("mode-saved").classList.toggle("active", mode === "saved");
  visible("focus-panel", mode === "focus");
  visible("full-panel", mode === "full");
  visible("saved-panel", mode === "saved");
  if (mode !== "full") fullRunning = false;
  renderFocus();
  renderFull();
  renderSaved();
}

function renderFocus() {
  const b = blocks.find((item) => item.id === selected);
  visible("focus-empty", !b);
  visible("focus-content", Boolean(b));
  if (!b) return;

  const idx = blocks.indexOf(b);
  const statusEl = $("focus-status");
  $("focus-position").textContent = "Trang " + b.page + " · Đoạn " + b.id.split("-")[1];
  $("source-text").textContent = b.text;
  statusEl.textContent = cache.has(b.id)
    ? "Hoàn thành"
    : pending.has(b.id)
      ? "Đang dịch..."
      : errors.has(b.id)
        ? "Lỗi"
        : "Đang chờ";
  statusEl.classList.toggle("is-done", cache.has(b.id));
  statusEl.classList.toggle("is-progress", pending.has(b.id));
  statusEl.classList.toggle("is-error", errors.has(b.id));

  $("translated-text").textContent =
    cache.get(b.id) ||
    errors.get(b.id) ||
    (pending.has(b.id) ? "Đang dịch đoạn văn..." : "Đang chờ đoạn ưu tiên...");
  $("copy-focus").disabled = !cache.has(b.id);
  $("copy-bilingual").disabled = !cache.has(b.id);
  $("prev-block").disabled = idx <= 0;
  $("next-block").disabled = idx >= blocks.length - 1;

  const isSaved = savedBlocks.has(b.id);
  $("bookmark-focus").classList.toggle("saved", isSaved);
  $("bookmark-label").textContent = isSaved ? "Đã lưu" : "Lưu";
  $("focus-note").value = blockNotes.get(b.id) || "";
  visible("source-section", showSource);
  visible("retry-focus", errors.has(b.id));
}

function renderFull() {
  const total = blocks.length;
  const done = cache.size;
  const pct = total ? Math.round((done / total) * 100) : 0;

  $("progress-label").textContent = done + " / " + total + " đoạn";
  $("progress-pct").textContent = pct + "%";
  $("progress-fill").style.width = pct + "%";
  $("start-full").disabled = !doc || !total || done === total;
  $("start-full").textContent = fullRunning
    ? "Tạm dừng"
    : done && done < total
      ? "Tiếp tục"
      : "Bắt đầu dịch";

  const noExport = done === 0;
  $("export").disabled = noExport;
  $("export-bilingual").disabled = noExport;
  $("export-txt").disabled = noExport;
  $("full-status").textContent = errors.size
    ? errors.size + " đoạn lỗi. Chọn Tiếp tục để thử lại."
    : fullRunning
      ? "Đang dịch lần lượt từng đoạn…"
      : done && done === total
        ? "Đã dịch toàn bộ các đoạn văn trích xuất."
        : background
          ? "Đang hoàn tất yêu cầu hiện tại…"
          : "Bản dịch xuất hiện khi từng đoạn hoàn thành.";

  const sel = blocks.find((item) => item.id === selected);
  visible("priority-preview", Boolean(sel));
  if (sel) {
    $("priority-position").textContent =
      "Trang " + sel.page + " · Đoạn " + sel.id.split("-")[1];
    $("priority-text").textContent =
      cache.get(sel.id) ||
      errors.get(sel.id) ||
      (pending.has(sel.id) ? "Đang dịch…" : "Đang chờ…");
  }

  if (mode !== "full") return;
  const query = ($("full-search")?.value || "").trim().toLocaleLowerCase("vi");
  const results = $("full-results");
  results.replaceChildren();

  for (const b of blocks) {
    if (!cache.has(b.id) && !errors.has(b.id)) continue;
    const text = cache.get(b.id) || errors.get(b.id);
    if (
      query &&
      !text.toLocaleLowerCase("vi").includes(query) &&
      !b.text.toLocaleLowerCase("vi").includes(query)
    ) {
      continue;
    }
    const row = element("div", "full-result" + (errors.has(b.id) ? " error" : ""));
    const jumpBtn = element(
      "button",
      "result-title",
      "Trang " + b.page + " · Đoạn " + b.id.split("-")[1] + " ↗"
    );
    jumpBtn.onclick = () => {
      goPage(b.page);
      selectBlock(b.id);
      setMode("focus");
    };
    row.append(jumpBtn, element("p", "", text));
    results.append(row);
  }
}

function getSavedItems() {
  return blocks.filter(
    (b) => savedBlocks.has(b.id) || (blockNotes.get(b.id) || "").trim().length > 0
  );
}

function renderSaved() {
  const items = getSavedItems();
  $("saved-count").textContent = items.length;
  $("export-saved").disabled = items.length === 0;
  visible("saved-empty", items.length === 0);

  const list = $("saved-list");
  list.replaceChildren();
  for (const b of items) {
    const row = element("div", "full-result");
    const jumpBtn = element(
      "button",
      "result-title",
      "Trang " +
        b.page +
        " · Đoạn " +
        b.id.split("-")[1] +
        (savedBlocks.has(b.id) ? " ★" : "") +
        " ↗"
    );
    jumpBtn.onclick = () => {
      goPage(b.page);
      selectBlock(b.id);
      setMode("focus");
    };
    row.append(jumpBtn, element("p", "", cache.get(b.id) || b.text));
    const note = (blockNotes.get(b.id) || "").trim();
    if (note) row.append(element("div", "saved-note", "Ghi chú: " + note));
    list.append(row);
  }
}

function setTransFontSize(next) {
  transFontSize = Math.max(13, Math.min(22, next));
  if (document.documentElement?.style?.setProperty) {
    document.documentElement.style.setProperty("--trans-size", transFontSize + "px");
  }
}

// Xuất từ dữ liệu đã có trong trình duyệt.
function baseFilename() {
  return doc.filename.replace(/\.pdf$/i, "");
}

function exportMarkdown() {
  if (!doc || !cache.size) return;
  const out = [
    "# Bản dịch: " + doc.filename,
    "",
    "Tiến độ: " + cache.size + "/" + blocks.length + " đoạn.",
    "",
  ];
  for (const p of doc.pages) {
    out.push("## Trang " + p.number, "");
    for (const b of p.blocks) {
      out.push(cache.has(b.id) ? cache.get(b.id) : "_(Chưa dịch: đoạn " + b.id + ")_", "");
    }
  }
  downloadFile(out.join("\n"), baseFilename() + "-vi.md", "text/markdown;charset=utf-8");
}

function exportBilingual() {
  if (!doc || !cache.size) return;
  const out = ["# Bản dịch song ngữ: " + doc.filename, ""];
  for (const p of doc.pages) {
    out.push("## Trang " + p.number, "");
    for (const b of p.blocks) {
      if (!cache.has(b.id)) continue;
      out.push("> " + b.text.replace(/\n/g, "\n> "), "", cache.get(b.id), "");
    }
  }
  downloadFile(
    out.join("\n"),
    baseFilename() + "-song-ngu.md",
    "text/markdown;charset=utf-8"
  );
}

function exportPlainText() {
  if (!doc || !cache.size) return;
  const out = [doc.filename, ""];
  for (const p of doc.pages) {
    out.push("--- Trang " + p.number + " ---", "");
    for (const b of p.blocks) {
      if (cache.has(b.id)) out.push(cache.get(b.id), "");
    }
  }
  downloadFile(out.join("\n"), baseFilename() + "-vi.txt", "text/plain;charset=utf-8");
}

function exportSavedNotes() {
  const items = getSavedItems();
  if (!doc || !items.length) return;
  const out = ["# Ghi chú & đoạn đã lưu: " + doc.filename, ""];
  for (const b of items) {
    out.push("## Trang " + b.page + " · Đoạn " + b.id.split("-")[1], "");
    out.push("> " + b.text.replace(/\n/g, "\n> "), "");
    if (cache.has(b.id)) out.push(cache.get(b.id), "");
    const note = (blockNotes.get(b.id) || "").trim();
    if (note) out.push("**Ghi chú:** " + note, "");
  }
  downloadFile(
    out.join("\n"),
    baseFilename() + "-ghi-chu.md",
    "text/markdown;charset=utf-8"
  );
}
