"use strict";

// Thư viện. Chọn tệp mới qua uploadFiles(), mở tệp trong phiên qua openSavedDocument().

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const LIMIT_TEXT = "Tối đa 25 MB và 100 trang mỗi tệp";

function bindLibraryEvents() {
  $("demo-btn").onclick = $("empty-demo").onclick = $("empty-lib-demo").onclick = () =>
    openDocument("demo");
  $("file-input").onchange = (e) => uploadFiles(e.target.files);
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

function setLibraryFilter(value) {
  libraryFilter = value;
  for (const button of document.querySelectorAll("[data-filter]")) {
    const active = button.dataset.filter === value;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  renderLibrary();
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
    "Giữ " + libraryLimit + " PDF trong phiên · Bản dịch lưu trên máy · API nhận đoạn dịch và ngữ cảnh lân cận";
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
