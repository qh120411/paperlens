"use strict";

// Bảng thuật ngữ của PDF. Chỉ thao tác tạo bảng mới yêu cầu backend gọi model.

let glossaryRequest = 0;

function bindGlossaryEvents() {
  $("open-glossary").onclick = () => editGlossary("open");
  $("generate-glossary").onclick = () => editGlossary("generate");
  $("save-glossary").onclick = () => editGlossary("save");
  $("close-glossary").onclick = () => $("glossary-dialog").close();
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
