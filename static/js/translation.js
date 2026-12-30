"use strict";

// Luồng dịch. Chọn đoạn hoặc bật dịch toàn bộ, sau đó pump() quyết định đoạn nào được gửi.

function bindTranslationEvents() {
  $("start-full").onclick = startFull;
  $("retry-focus").onclick = () => {
    if (!selected) return;
    errors.delete(selected);
    urgent = selected;
    pump();
  };
}

function selectBlock(id) {
  if (!doc) return;
  selected = id;
  for (const el of $("paper-overlay").children) {
    el.classList.toggle("selected", el.dataset.id === id);
  }
  if (needsTranslation(id)) {
    urgent = id;
    pump();
  }
  renderFocus();
  renderFull();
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

function needsTranslation(id) {
  return !cache.has(id) && !pending.has(id) && !errors.has(id);
}

function canTranslate() {
  return Boolean(doc && (doc.demo || apiConfigured));
}

function foregroundBusy() {
  return [...foregroundIds].some((id) => pending.has(id));
}

function pump() {
  if (!doc) return;

  // Ưu tiên đoạn vừa chọn ngay cả khi một đoạn khác đang dịch nền.
  if (urgent && !needsTranslation(urgent)) urgent = null;
  if (urgent && !foregroundBusy()) {
    const id = urgent;
    urgent = null;
    runTranslation(id, "foreground");
  }

  // Mỗi lần chỉ bắt đầu một đoạn nền. Khi xong, runTranslation() gọi lại pump().
  if (background || !fullRunning || mode !== "full" || urgent || foregroundBusy()) return;
  const next = blocks.find((block) => needsTranslation(block.id));
  if (next) {
    background = next.id;
    runTranslation(next.id, "background");
  } else if (pending.size === 0) {
    fullRunning = false;
    renderFull();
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
