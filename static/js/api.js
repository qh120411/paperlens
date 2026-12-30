"use strict";

/**
 * Perform a fetch request and parse JSON response with friendly Vietnamese errors.
 * @param {string} url
 * @param {RequestInit=} options
 */
async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Không thể đọc phản hồi máy chủ.");
  }
  if (!response.ok) {
    throw new Error(
      typeof payload.detail === "string"
        ? payload.detail
        : "Máy chủ không thể xử lý yêu cầu."
    );
  }
  return payload;
}

const PaperLensAPI = {
  status: () => fetchJson("/api/status"),
  listDocuments: () => fetchJson("/api/documents"),
  getDocument: (id) => fetchJson("/api/documents/" + id),
  getGlossary: (id) => fetchJson("/api/documents/" + id + "/glossary"),
  generateGlossary: (id) =>
    fetchJson("/api/documents/" + id + "/glossary/generate", { method: "POST" }),
  saveGlossary: (id, terms) =>
    fetchJson("/api/documents/" + id + "/glossary", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(terms),
    }),
  createDemo: () => fetchJson("/api/demo", { method: "POST" }),
  uploadPdf: (file) => {
    const form = new FormData();
    form.append("file", file);
    return fetchJson("/api/documents", { method: "POST", body: form });
  },
  translateBlock: (docId, blockId, signal) =>
    fetchJson("/api/documents/" + docId + "/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ block_id: blockId }),
      signal,
    }),
  pageImageUrl: (docId, pageNumber) =>
    "/api/documents/" + docId + "/pages/" + pageNumber + ".png",
};
