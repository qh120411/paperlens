"use strict";

// Điểm khởi động. Các tệp chức năng dùng chung trạng thái được khai báo ở đây.

// Tài liệu đang mở và các đoạn theo thứ tự đọc.
let doc = null;
let blocks = [];
let page = 1;
let zoom = 100;
let mode = "focus";
let selected = null;
let savedBlocks = new Set();
let blockNotes = new Map();

const documentStates = new Map();

// Hàng đợi dịch. Mỗi lần đổi tài liệu, epoch tăng để bỏ qua phản hồi cũ.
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

// Thư viện và trạng thái tải tệp.
let opening = false;

let library = [];
let libraryReady = false;
let libraryFilter = "all";
let favoritesOnly = false;
let libraryLayout = "grid";
let libraryLimit = 4;
let uploading = false;
const favorites = new Set();

// Tùy chọn hiển thị và bộ hẹn giờ.
let hoverEnabled = true;
let hoverDelay = 450;
let showBoxes = true;
let showSource = true;
let sidebarOpen = true;
let transFontSize = 15;
let hoverTimer = null;
let toastTimer = null;

function startApp() {
  bindLibraryEvents();
  bindReaderEvents();
  bindTranslationEvents();
  bindPanelEvents();
  bindGlossaryEvents();

  renderPage();
  renderFull();
  checkAPI();
  refreshLibrary();
}

// Dữ liệu từ cả hai đường mở PDF (tải lên hoặc chọn lại từ thư viện) đi qua đây.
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

async function checkAPI() {
  try {
    const data = await PaperLensAPI.status();
    apiConfigured = Boolean(data.configured);
  } catch {
    apiConfigured = false;
  }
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

function toast(message) {
  $("toast").textContent = message;
  visible("toast", true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => visible("toast", false), 3400);
}

startApp();
