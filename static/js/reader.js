"use strict";

// Trang PDF. renderPage() đặt các nút chọn đoạn lên ảnh trang theo tọa độ từ backend.

function bindReaderEvents() {
  $("prev-page").onclick = () => goPage(page - 1);
  $("next-page").onclick = () => goPage(page + 1);
  $("page-jump").onchange = () => {
    const n = parseInt($("page-jump").value, 10);
    if (!Number.isNaN(n)) goPage(n);
    else $("page-jump").value = String(page);
  };
  $("zoom-out").onclick = () => setZoom(zoom - 10);
  $("zoom-in").onclick = () => setZoom(zoom + 10);
  $("zoom-reset").onclick = () => setZoom(100);
  $("toggle-sidebar").onclick = toggleSidebar;
  $("hover-toggle").onclick = () => {
    hoverEnabled = !hoverEnabled;
    $("hover-toggle").classList.toggle("toggle-on", hoverEnabled);
    $("hover-delay").disabled = !hoverEnabled;
    updateHoverHint();
  };
  $("hover-delay").onchange = () => {
    hoverDelay = Number($("hover-delay").value) || 450;
    updateHoverHint();
  };
  $("toggle-boxes").onclick = () => {
    showBoxes = !showBoxes;
    $("toggle-boxes").classList.toggle("toggle-on", showBoxes);
    $("paper-sheet").classList.toggle("show-boxes", showBoxes);
  };
  $("prev-block").onclick = () => stepBlock(-1);
  $("next-block").onclick = () => stepBlock(1);
  document.addEventListener("keydown", (e) => {
    if (
      $("glossary-dialog").open ||
      e.target.matches("input,textarea,select,button") ||
      !$("library-view").classList.contains("hidden")
    ) {
      return;
    }
    if (e.key === "ArrowRight") goPage(page + 1);
    if (e.key === "ArrowLeft") goPage(page - 1);
    if (e.key === "j" || e.key === "J") stepBlock(1);
    if (e.key === "k" || e.key === "K") stepBlock(-1);
    if (e.key === "b" || e.key === "B") toggleSidebar();
  });
  initSplitResizer();
}

function renderDocument() {
  visible("open-glossary", !doc.demo);
  $("file-name").textContent = doc.filename;
  $("doc-count").textContent = doc.pages.length + " trang";
  $("page-list").replaceChildren();

  for (const p of doc.pages) {
    const button = document.createElement("button");
    button.className = "page-item";
    button.dataset.page = p.number;

    const thumb = document.createElement("img");
    thumb.src = PaperLensAPI.pageImageUrl(doc.id, p.number);
    thumb.loading = "lazy";
    thumb.alt = "";

    const info = document.createElement("span");
    info.textContent = "Trang " + p.number;
    const count = document.createElement("small");
    count.textContent = p.blocks.length + " đoạn";
    info.append(count);

    button.append(thumb, info);
    button.onclick = () => goPage(p.number);
    $("page-list").append(button);
  }

  visible("empty-state", false);
  visible("paper-sheet", true);
  renderPage();
  renderFocus();
  renderFull();
  renderSaved();
}

function goPage(nextPage) {
  if (!doc) return;
  const clamped = Math.max(1, Math.min(doc.pages.length, nextPage));
  if (clamped === page) return;
  clearTimeout(hoverTimer);
  page = clamped;
  renderPage();
}

function renderPage() {
  if (!doc) {
    $("prev-page").disabled = true;
    $("next-page").disabled = true;
    return;
  }
  const current = doc.pages[page - 1];
  $("paper-image").src = PaperLensAPI.pageImageUrl(doc.id, page);
  $("paper-sheet").style.aspectRatio = current.width + " / " + current.height;
  $("paper-sheet").style.width = zoom + "%";
  $("paper-sheet").style.maxWidth = (780 * zoom) / 100 + "px";
  $("paper-sheet").classList.toggle("show-boxes", showBoxes);

  $("zoom-value").textContent = zoom + "%";
  $("page-jump").value = String(page);
  $("page-jump").max = String(doc.pages.length);
  $("page-number").textContent = "/ " + doc.pages.length;
  $("prev-page").disabled = page === 1;
  $("next-page").disabled = page === doc.pages.length;
  updatePdfStatus();

  $("paper-overlay").replaceChildren();
  for (const b of current.blocks) {
    const el = document.createElement("button");
    el.className = "text-block";
    el.dataset.id = b.id;
    const [x0, y0, x1, y1] = b.rect;
    Object.assign(el.style, {
      left: x0 * 100 + "%",
      top: y0 * 100 + "%",
      width: (x1 - x0) * 100 + "%",
      height: (y1 - y0) * 100 + "%",
    });
    el.setAttribute("aria-label", "Dịch đoạn " + b.id + ": " + b.text.slice(0, 100));
    if (cache.has(b.id)) el.classList.add("done");
    if (selected === b.id) el.classList.add("selected");

    el.addEventListener("pointerenter", () => {
      if (!hoverEnabled) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => selectBlock(b.id), hoverDelay);
    });
    el.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
    el.addEventListener("click", () => {
      clearTimeout(hoverTimer);
      selectBlock(b.id);
    });
    $("paper-overlay").append(el);
  }

  for (const item of $("page-list").children) {
    item.classList.toggle("active", Number(item.dataset.page) === page);
  }
  $("reader-scroll").scrollTop = 0;
}

function stepBlock(delta) {
  if (!blocks.length) return;
  const idx = blocks.findIndex((b) => b.id === selected);
  const nextIdx =
    idx === -1 ? 0 : Math.max(0, Math.min(blocks.length - 1, idx + delta));
  const target = blocks[nextIdx];
  if (target.page !== page) goPage(target.page);
  selectBlock(target.id);
}

function updatePdfStatus() {
  const current = doc?.pages?.[page - 1];
  if (!current) return;
  $("pdf-status").textContent = current.blocks.length
    ? current.blocks.length +
      " đoạn trên trang " +
      page +
      " · " +
      cache.size +
      "/" +
      blocks.length +
      " đã dịch"
    : "Không có văn bản chọn được trên trang này";
}

function setZoom(value) {
  zoom = Math.max(50, Math.min(200, value));
  if (!doc) return;
  $("paper-sheet").style.width = zoom + "%";
  $("paper-sheet").style.maxWidth = (780 * zoom) / 100 + "px";
  $("zoom-value").textContent = zoom + "%";
}

function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  $("workspace").classList.toggle("sidebar-hidden", !sidebarOpen);
  $("toggle-sidebar").classList.toggle("active", sidebarOpen);
}

function updateHoverHint() {
  $("reader-hint").textContent = hoverEnabled
    ? "Giữ chuột " +
      hoverDelay +
      " ms hoặc nhấp đoạn văn · ←/→ trang · J/K đoạn · B mục lục"
    : "Chế độ chỉ nhấp chuột để dịch · ←/→ trang · J/K đoạn · B mục lục";
}

function initSplitResizer() {
  if (typeof window === "undefined" || !$("split-resizer")) return;
  const resizer = $("split-resizer");
  let resizing = false;

  resizer.addEventListener("pointerdown", (e) => {
    resizing = true;
    resizer.classList.add("dragging");
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    if (resizer.setPointerCapture) resizer.setPointerCapture(e.pointerId);
  });

  window.addEventListener("pointermove", (e) => {
    if (!resizing) return;
    const width = Math.max(
      280,
      Math.min(window.innerWidth * 0.62, window.innerWidth - e.clientX)
    );
    $("workspace").style.setProperty("--panel-w", Math.round(width) + "px");
  });

  const stopResize = () => {
    if (!resizing) return;
    resizing = false;
    resizer.classList.toggle("dragging", false);
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
  };
  window.addEventListener("pointerup", stopResize);
  window.addEventListener("pointercancel", stopResize);
}
