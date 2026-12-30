"use strict";

/* ================= APPLICATION STATE ================= */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const LIMIT_TEXT = "Tối đa 25 MB và 100 trang mỗi tệp";

let doc = null;
let blocks = [];
let page = 1;
let zoom = 100;
let mode = "focus";
let selected = null;
let cache = new Map();
let errors = new Map();
let pending = new Set();
let foregroundIds = new Set();
let controllers = new Set();
let urgent = null;
let background = null;
let fullRunning = false;
let apiConfigured = false;
let epoch = 0;
let hoverTimer = null;
let toastTimer = null;
let opening = false;

let library = [];
let libraryReady = false;
let libraryFilter = "all";
let favoritesOnly = false;
let libraryLayout = "grid";
let libraryLimit = 4;
let uploading = false;

let hoverEnabled = true;
let hoverDelay = 450;
let showBoxes = true;
let showSource = true;
let sidebarOpen = true;
let transFontSize = 15;

let savedBlocks = new Set();
let blockNotes = new Map();

const documentStates = new Map();
const favorites = new Set();

/* ================= HELPERS ================= */
function toast(message) {
  $("toast").textContent = message;
  visible("toast", true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => visible("toast", false), 3400);
}

function saveDocumentState() {
  if (!doc) return;
  documentStates.set(doc.id, {
    page,
    zoom,
    selected,
    cache: new Map(cache),
    savedBlocks: new Set(savedBlocks),
    blockNotes: new Map(blockNotes),
  });
}

function showReader() {
  visible("library-view", false);
  visible("reader-view", true);
  document.title = doc.filename + " — PaperLens";
}

function showLibrary() {
  saveDocumentState();
  clearTimeout(hoverTimer);
  fullRunning = false;
  urgent = null;
  renderFull();
  visible("reader-view", false);
  visible("library-view", true);
  document.title = "PaperLens — Đọc & dịch PDF";
  refreshLibrary();
}

function resetState() {
  epoch++;
  for (const controller of controllers) {
    controller.abort();
  }
  controllers.clear();
  foregroundIds.clear();
  clearTimeout(hoverTimer);
  selected = null;
  cache = new Map();
  errors = new Map();
  pending = new Set();
  savedBlocks = new Set();
  blockNotes = new Map();
  urgent = null;
  background = null;
  fullRunning = false;
  page = 1;
  zoom = 100;
}

function activateDocument(data) {
  saveDocumentState();
  resetState();
  doc = data;
  blocks = doc.pages.flatMap((p) => p.blocks);
  const saved = documentStates.get(doc.id);
  cache = new Map([
    ...(saved?.cache || []),
    ...Object.entries(data.translations || {}),
  ]);
  savedBlocks = new Set(saved?.savedBlocks || []);
  blockNotes = new Map(saved?.blockNotes || []);
  page = Math.max(1, Math.min(doc.pages.length, saved?.page || 1));
  zoom = saved?.zoom || 100;
  selected = saved?.selected || null;
  setMode("focus");
  renderDocument();
  syncNote();
}

function syncNote() {
  $("api-state").classList.toggle("ready", apiConfigured);
  $("api-state").lastChild.nodeValue = apiConfigured
    ? "Đã cấu hình AI"
    : "Chưa cấu hình AI";
  $("translator-note").textContent = doc?.demo
    ? "Bản dịch minh họa có sẵn"
    : apiConfigured
      ? "Dịch bằng model đã cấu hình"
      : "Cần cấu hình .env để dịch PDF thật";
}

async function checkAPI() {
  try {
    const data = await PaperLensAPI.status();
    apiConfigured = Boolean(data.configured);
  } catch {
    apiConfigured = false;
  }
  syncNote();
}

function canTranslate() {
  return Boolean(doc && (doc.demo || apiConfigured));
}

function foregroundBusy() {
  return [...foregroundIds].some((id) => pending.has(id));
}

/* ================= LIBRARY ================= */
async function refreshLibrary() {
  try {
    const data = await PaperLensAPI.listDocuments();
    library = data.documents;
    libraryLimit = data.limit;
    libraryReady = true;
    const validIds = new Set(library.map((item) => item.id));
    for (const id of documentStates.keys()) {
      if (!validIds.has(id)) documentStates.delete(id);
    }
    for (const id of favorites) {
      if (!validIds.has(id)) favorites.delete(id);
    }
    visible("library-error", false);
    renderLibrary();
    return true;
  } catch (err) {
    $("library-error-text").textContent =
      "Không thể tải thư viện. " + err.message;
    visible("library-error", true);
    visible("library-empty", false);
    return false;
  } finally {
    visible("library-loading", false);
  }
}

function renderLibrary() {
  if (!libraryReady) return;
  const hasDocs = library.length > 0;

  $("stat-papers").textContent = library.length;
  $("sidebar-count").textContent = library.length;
  $("favorite-count").textContent = favorites.size;
  $("stat-pages").textContent = library.reduce((n, item) => n + item.page_count, 0);
  $("stat-translated").textContent = library.reduce(
    (n, item) => n + item.translated_count,
    0
  );

  // Hide zero counts and secondary controls when no documents are loaded.
  visible("sidebar-count", hasDocs);
  visible("favorite-count", favorites.size > 0);
  visible("inline-stats", hasDocs);
  visible("lib-controls", hasDocs);
  visible("upload-zone", hasDocs);

  $("session-limit").textContent =
    "PDF lưu trên máy, API nhận đoạn dịch và ngữ cảnh lân cận · giữ " +
    libraryLimit +
    " paper gần nhất · xóa khi tắt server";
  $("papers-title").firstChild.nodeValue = favoritesOnly
    ? "Đã đánh dấu "
    : "Paper của bạn ";
  $("library-description").textContent = favoritesOnly
    ? "Những tài liệu bạn đánh dấu sao để mở lại nhanh."
    : "Tài liệu đọc và dịch từng đoạn trên máy cục bộ.";

  $("nav-library").classList.toggle("active", !favoritesOnly);
  $("nav-favorites").classList.toggle("active", favoritesOnly);
  $("nav-library").setAttribute("aria-current", favoritesOnly ? "false" : "page");
  $("nav-favorites").setAttribute("aria-current", favoritesOnly ? "page" : "false");

  const query = $("paper-search").value.trim().toLocaleLowerCase("vi");
  const filtered = library.filter((item) => {
    if (favoritesOnly && !favorites.has(item.id)) return false;
    if (!item.filename.toLocaleLowerCase("vi").includes(query)) return false;
    if (libraryFilter === "all") return true;
    const isComplete =
      item.block_count > 0 && item.translated_count === item.block_count;
    if (libraryFilter === "complete") return isComplete;
    return item.translated_count > 0 && !isComplete;
  });

  $("library-count").textContent = filtered.length;
  visible("library-count", hasDocs && filtered.length > 0);
  visible(
    "library-empty",
    !hasDocs && !favoritesOnly && !query && libraryFilter === "all"
  );
  visible(
    "no-results",
    filtered.length === 0 && (hasDocs || favoritesOnly || !!query || libraryFilter !== "all")
  );

  const grid = $("paper-grid");
  grid.replaceChildren();
  grid.classList.toggle("list-view", libraryLayout === "list");

  for (const item of filtered) {
    const card = element("article", "paper-card");
    const top = element("div", "paper-card-top");
    const type = element("span", "paper-type");
    type.append(icon("file"), element("span", "", item.demo ? "DEMO" : "PDF"));

    const isFav = favorites.has(item.id);
    const star = element("button", "favorite-button" + (isFav ? " saved" : ""));
    star.append(icon("star"));
    star.setAttribute(
      "aria-label",
      (isFav ? "Bỏ đánh dấu " : "Đánh dấu ") + item.filename
    );
    star.setAttribute("aria-pressed", String(isFav));
    star.onclick = () => {
      if (favorites.has(item.id)) favorites.delete(item.id);
      else favorites.add(item.id);
      renderLibrary();
    };
    top.append(type, star);

    const title = element("h3", "paper-title", item.filename.replace(/\.pdf$/i, ""));
    title.title = item.filename;
    const meta = element(
      "div",
      "paper-meta",
      item.page_count +
        " trang · " +
        item.block_count +
        " đoạn" +
        (item.demo ? " · Bài mẫu" : "")
    );

    const pct = item.block_count
      ? Math.round((item.translated_count / item.block_count) * 100)
      : 0;
    const isComplete = pct === 100 && item.block_count > 0;
    const isProgress = item.translated_count > 0 && !isComplete;

    const progress = element("div", "paper-progress");
    const caption = element("div", "paper-progress-caption");
    caption.append(
      element("span", "", item.translated_count + " / " + item.block_count + " đoạn"),
      element("span", "", pct + "%")
    );
    const track = element(
      "div",
      "paper-progress-track" +
        (isComplete ? " status-done" : isProgress ? " status-progress" : "")
    );
    const fill = element("span", "");
    fill.style.width = pct + "%";
    track.append(fill);
    progress.append(caption, track);

    const bottom = element("div", "paper-card-bottom");
    const status = element(
      "span",
      "paper-status" + (isComplete ? " is-done" : isProgress ? " is-progress" : ""),
      isComplete ? "Hoàn thành" : isProgress ? "Đang dịch" : "Chưa dịch"
    );
    const savedPage = doc?.id === item.id ? page : documentStates.get(item.id)?.page;
    const open = element("button", "open-paper");
    open.append(
      element("span", "", savedPage ? "Đọc tiếp · Tr. " + savedPage : "Mở"),
      icon("arrow")
    );
    open.setAttribute("aria-label", "Mở " + item.filename);
    open.disabled = opening || uploading;
    open.onclick = () => openSavedDocument(item.id);

    bottom.append(status, open);
    card.append(top, title, meta, progress, bottom);
    grid.append(card);
  }
}

function setLibraryBusy(busy) {
  $("library-content").setAttribute("aria-busy", String(busy));
  const ids = [
    "add-papers",
    "empty-upload",
    "empty-lib-demo",
    "browse-files",
    "file-input",
    "demo-btn",
    "empty-demo",
  ];
  for (const id of ids) {
    const el = $(id);
    if (el) el.disabled = busy;
  }
}

async function openSavedDocument(id) {
  if (opening || uploading) return;
  opening = true;
  setLibraryBusy(true);
  renderLibrary();
  try {
    const data = await PaperLensAPI.getDocument(id);
    activateDocument(data);
    showReader();
  } catch (err) {
    toast(err.message);
    await refreshLibrary();
  } finally {
    opening = false;
    setLibraryBusy(false);
    renderLibrary();
  }
}

async function openDocument(kind, file, enterReader = true) {
  if (opening) return false;
  opening = true;
  setLibraryBusy(true);
  toast("Đang đọc tài liệu...");
  try {
    const data =
      kind === "demo"
        ? await PaperLensAPI.createDemo()
        : await PaperLensAPI.uploadPdf(file);
    if (enterReader) {
      activateDocument(data);
      showReader();
    }
    await refreshLibrary();
    if (!enterReader) return true;
    if (!blocks.length) {
      toast("PDF không có lớp văn bản. Chưa hỗ trợ OCR.");
    } else {
      toast(
        doc.demo
          ? "Đã mở bài mẫu. Trỏ hoặc nhấp đoạn văn để dịch."
          : "Đã mở PDF (" + blocks.length + " đoạn văn)."
      );
    }
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  } finally {
    opening = false;
    setLibraryBusy(uploading);
    $("file-input").value = "";
    renderLibrary();
  }
}

async function uploadFiles(files) {
  if (opening || uploading) return;
  const list = Array.from(files);
  if (!list.length) return;
  if (list.some((file) => !/\.pdf$/i.test(file.name))) {
    toast("Vui lòng chỉ chọn tệp PDF.");
    return;
  }
  if (list.some((file) => file.size > MAX_UPLOAD_BYTES)) {
    toast(LIMIT_TEXT + ".");
    return;
  }
  if (list.length > libraryLimit) {
    toast("Bạn có thể thêm tối đa " + libraryLimit + " PDF cùng lúc trong phiên này.");
    return;
  }
  uploading = true;
  setLibraryBusy(true);
  let success = 0;
  try {
    for (const file of list) {
      if (await openDocument("pdf", file, list.length === 1)) {
        success++;
      }
    }
    if (list.length > 1) {
      showLibrary();
      toast("Đã thêm " + success + " / " + list.length + " paper vào thư viện.");
    }
    if (success && library.length === libraryLimit) {
      toast(
        "Thư viện giữ " +
          libraryLimit +
          " paper gần nhất. Thêm mới sẽ thay paper cũ nhất."
      );
    }
  } finally {
    uploading = false;
    setLibraryBusy(false);
    $("file-input").value = "";
    renderLibrary();
  }
}

/* ================= READER ================= */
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

function setZoom(value) {
  zoom = Math.max(50, Math.min(200, value));
  if (!doc) return;
  $("paper-sheet").style.width = zoom + "%";
  $("paper-sheet").style.maxWidth = (780 * zoom) / 100 + "px";
  $("zoom-value").textContent = zoom + "%";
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

function selectBlock(id) {
  if (!doc) return;
  selected = id;
  for (const el of $("paper-overlay").children) {
    el.classList.toggle("selected", el.dataset.id === id);
  }
  if (!cache.has(id) && !pending.has(id) && !errors.has(id)) {
    urgent = id;
    pump();
  }
  renderFocus();
  renderFull();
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

/* ================= TRANSLATION SCHEDULER ================= */
function pump() {
  if (!doc) return;
  if (urgent && (cache.has(urgent) || pending.has(urgent) || errors.has(urgent))) {
    urgent = null;
  }
  // Dedicated foreground lane gives pointer requests precedence over background batching.
  if (
    urgent &&
    !cache.has(urgent) &&
    !pending.has(urgent) &&
    !errors.has(urgent) &&
    !foregroundBusy()
  ) {
    const id = urgent;
    urgent = null;
    runTranslation(id, "foreground");
  }
  if (!background && fullRunning && mode === "full" && !urgent && !foregroundBusy()) {
    const next = blocks.find(
      (b) => !cache.has(b.id) && !pending.has(b.id) && !errors.has(b.id)
    );
    if (next) {
      background = next.id;
      runTranslation(next.id, "background");
    } else if (pending.size === 0) {
      fullRunning = false;
      renderFull();
    }
  }
}

async function runTranslation(id, lane) {
  if (!doc || cache.has(id) || pending.has(id)) return;
  if (!canTranslate()) {
    errors.set(
      id,
      "Chưa cấu hình AI. Mở file .env, điền model và API rồi khởi động lại ứng dụng."
    );
    if (background === id) background = null;
    fullRunning = false;
    renderFocus();
    renderFull();
    return;
  }

  const myEpoch = epoch;
  const myDoc = doc.id;
  const controller = new AbortController();
  controllers.add(controller);
  pending.add(id);
  if (lane === "foreground") foregroundIds.add(id);
  renderFocus();
  renderFull();

  try {
    const data = await PaperLensAPI.translateBlock(myDoc, id, controller.signal);
    if (myEpoch !== epoch) return;
    cache.set(id, data.translation);
    errors.delete(id);
    const entry = library.find((item) => item.id === myDoc);
    if (entry) {
      entry.translated_count = cache.size;
      renderLibrary();
    }
    const overlayEl = [...$("paper-overlay").children].find(
      (el) => el.dataset.id === id
    );
    if (overlayEl) overlayEl.classList.add("done");
    updatePdfStatus();
  } catch (err) {
    if (myEpoch !== epoch) return;
    errors.set(id, err.message);
    if (lane === "background") {
      fullRunning = false;
      toast("Đã tạm dừng dịch toàn bộ. Kiểm tra lỗi rồi tiếp tục.");
    }
  } finally {
    controllers.delete(controller);
    if (myEpoch === epoch) {
      pending.delete(id);
      if (lane === "foreground") foregroundIds.delete(id);
      if (background === id) background = null;
      renderFocus();
      renderFull();
      renderSaved();
      pump();
    }
  }
}

/* ================= PANELS & EXPORTS ================= */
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

function startFull() {
  if (!doc) return;
  if (fullRunning) {
    fullRunning = false;
    renderFull();
    return;
  }
  if (!canTranslate()) {
    toast("Chưa cấu hình AI. Mở file .env để thiết lập model.");
    return;
  }
  errors.clear();
  fullRunning = true;
  renderFull();
  pump();
}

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

/* ================= CONTROLS & EVENTS ================= */
function toggleSidebar() {
  sidebarOpen = !sidebarOpen;
  $("workspace").classList.toggle("sidebar-hidden", !sidebarOpen);
  $("toggle-sidebar").classList.toggle("active", sidebarOpen);
}

function setTransFontSize(next) {
  transFontSize = Math.max(13, Math.min(22, next));
  if (document.documentElement?.style?.setProperty) {
    document.documentElement.style.setProperty("--trans-size", transFontSize + "px");
  }
}

function updateHoverHint() {
  $("reader-hint").textContent = hoverEnabled
    ? "Giữ chuột " +
      hoverDelay +
      " ms hoặc nhấp đoạn văn · ←/→ trang · J/K đoạn · B mục lục"
    : "Chế độ chỉ nhấp chuột để dịch · ←/→ trang · J/K đoạn · B mục lục";
}

function bindDropZone(el) {
  if (!el) return;
  let dragDepth = 0;
  el.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    el.classList.add("dragging");
  });
  el.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  });
  el.addEventListener("dragleave", () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      el.classList.toggle("dragging", false);
    }
  });
  el.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    el.classList.toggle("dragging", false);
    uploadFiles(e.dataTransfer.files);
  });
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

function setLibraryFilter(value) {
  libraryFilter = value;
  for (const button of document.querySelectorAll("[data-filter]")) {
    const active = button.dataset.filter === value;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  renderLibrary();
}

function formatTerms(terms) {
  return Object.entries(terms)
    .map(([source, translation]) => source + " = " + translation)
    .join("\n");
}

function parseTerms(text) {
  const terms = new Map();
  for (const [index, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    const split = line.indexOf("=");
    const source = line.slice(0, split).trim();
    const translation = line.slice(split + 1).trim();
    if (split < 1 || !source || !translation) {
      throw new Error("Dòng " + (index + 1) + " cần có dạng Anh = Việt.");
    }
    terms.set(source, translation);
  }
  return Object.fromEntries(terms);
}

async function editGlossary(action) {
  const dialog = $("glossary-dialog");
  const status = $("glossary-status");
  const input = $("custom-terms");
  const generate = $("generate-glossary");
  const save = $("save-glossary");
  if (action === "open") {
    clearTimeout(hoverTimer);
    input.value = "";
    $("generated-terms").textContent = "";
    $("global-terms").textContent = "";
    $("glossary-info").textContent = "";
    visible("generate-glossary", false);
    dialog.showModal();
  }
  input.disabled = generate.disabled = save.disabled = true;
  status.textContent = action === "generate" ? "Đang tạo thuật ngữ…" : "Đang xử lý…";
  const current = doc.id;
  const request = ++glossaryRequest;
  try {
    let tables;
    if (action === "save") {
      tables = await PaperLensAPI.saveGlossary(current, parseTerms(input.value));
    } else if (action === "generate") {
      tables = await PaperLensAPI.generateGlossary(current);
    } else {
      tables = await PaperLensAPI.getGlossary(current);
    }
    if (request !== glossaryRequest || current !== doc.id) return;
    const ready = tables.generated !== null;
    visible("generate-glossary", !ready);
    $("glossary-info").textContent = ready
      ? "AI đã tạo " + Object.keys(tables.generated).length + " thuật ngữ. Bảng được lưu trên máy."
      : "Tạo một lần cho PDF này. Ứng dụng gửi tối đa 1.200 ký tự mẫu đến API.";
    $("generated-terms").textContent = formatTerms(tables.generated || {});
    $("global-terms").textContent = formatTerms(tables.global) || "Chưa có thuật ngữ chung.";
    if (action !== "generate") input.value = formatTerms(tables.overrides);
    status.textContent = action === "save" ? "Đã lưu trên máy." : "";
  } catch (error) {
    if (request !== glossaryRequest) return;
    status.textContent = error.message;
    if (action === "open") return;
  }
  input.disabled = generate.disabled = save.disabled = false;
}

let glossaryRequest = 0;

function bindEvents() {
  $("open-glossary").onclick = () => editGlossary("open");
  $("generate-glossary").onclick = () => editGlossary("generate");
  $("save-glossary").onclick = () => editGlossary("save");
  $("close-glossary").onclick = () => $("glossary-dialog").close();
  $("mode-focus").onclick = () => setMode("focus");
  $("mode-full").onclick = () => setMode("full");
  $("mode-saved").onclick = () => setMode("saved");
  $("demo-btn").onclick = $("empty-demo").onclick = $("empty-lib-demo").onclick = () =>
    openDocument("demo");
  $("file-input").onchange = (e) => uploadFiles(e.target.files);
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
  $("font-dec").onclick = () => setTransFontSize(transFontSize - 1);
  $("font-inc").onclick = () => setTransFontSize(transFontSize + 1);
  $("toggle-source").onclick = () => {
    showSource = !showSource;
    $("toggle-source").textContent = showSource ? "Ẩn nguyên văn" : "Hiện nguyên văn";
    renderFocus();
  };
  $("toggle-source").textContent = "Ẩn nguyên văn";
  $("prev-block").onclick = () => stepBlock(-1);
  $("next-block").onclick = () => stepBlock(1);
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
  $("start-full").onclick = startFull;
  $("export").onclick = exportMarkdown;
  $("export-bilingual").onclick = exportBilingual;
  $("export-txt").onclick = exportPlainText;
  $("export-saved").onclick = exportSavedNotes;
  $("full-search").oninput = renderFull;
  $("retry-focus").onclick = () => {
    if (!selected) return;
    errors.delete(selected);
    urgent = selected;
    pump();
  };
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

  $("back-library").onclick = showLibrary;
  for (const id of ["add-papers", "empty-upload", "browse-files"]) {
    $(id).onclick = () => $("file-input").click();
  }
  $("retry-library").onclick = refreshLibrary;
  $("paper-search").oninput = renderLibrary;
  $("nav-library").onclick = () => {
    favoritesOnly = false;
    renderLibrary();
  };
  $("nav-favorites").onclick = () => {
    favoritesOnly = true;
    renderLibrary();
  };
  for (const button of document.querySelectorAll("[data-filter]")) {
    button.onclick = () => setLibraryFilter(button.dataset.filter);
  }
  $("clear-filters").onclick = () => {
    favoritesOnly = false;
    $("paper-search").value = "";
    setLibraryFilter("all");
  };
  for (const layout of ["grid", "list"]) {
    $("view-" + layout).onclick = () => {
      libraryLayout = layout;
      for (const value of ["grid", "list"]) {
        $("view-" + value).classList.toggle("active", value === layout);
        $("view-" + value).setAttribute("aria-pressed", String(value === layout));
      }
      renderLibrary();
    };
  }

  bindDropZone($("upload-zone"));
  bindDropZone($("library-empty"));
  initSplitResizer();
}

/* ================= BOOTSTRAP ================= */
bindEvents();
renderPage();
renderFull();
checkAPI();
refreshLibrary();
