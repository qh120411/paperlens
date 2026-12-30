// Run: node tests/test_scheduler.js — exercises the frontend scheduler without external APIs.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

class Element {
  constructor() {
    this.children = [];
    this.style = {};
    this.classList = {
      toggle() {},
      add() {},
      contains() {
        return false;
      },
    };
    this.lastChild = { nodeValue: "" };
    this.firstChild = { nodeValue: "" };
    this.dataset = {};
    this.value = "";
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  addEventListener() {}
  setAttribute() {}
}

const nodes = new Map();
const document = {
  getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  },
  createElement() {
    return new Element();
  },
  createElementNS() {
    return new Element();
  },
  querySelectorAll() {
    return [];
  },
  addEventListener() {},
};

const requests = [];
const fetch = (url, options = {}) => {
  if (url === "/api/status") {
    return Promise.resolve({ ok: true, json: async () => ({ configured: true }) });
  }
  if (url === "/api/documents") {
    return Promise.resolve({ ok: true, json: async () => ({ documents: [], limit: 4 }) });
  }
  const id = JSON.parse(options.body).block_id;
  return new Promise((resolve) =>
    requests.push({
      id,
      finish() {
        resolve({ ok: true, json: async () => ({ translation: "vi: " + id }) });
      },
    })
  );
};

const ctx = vm.createContext({
  document,
  fetch,
  AbortController,
  FormData: class FormData { append() {} },
  setTimeout,
  clearTimeout,
  console,
  Map,
  Set,
  Promise,
});

// Load the same scripts, in the same order, as the browser.
const html = fs.readFileSync(path.join(__dirname, "../static/index.html"), "utf8");
for (const [, file] of html.matchAll(/<script src="\/static\/js\/([\w.-]+\.js)"><\/script>/g)) {
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../static/js", file), "utf8"),
    ctx,
    { filename: file }
  );
}

const step = () => new Promise((r) => setImmediate(r));

(async () => {
  await step();
  vm.runInContext(
    `doc={id:"test",demo:false,filename:"x.pdf",pages:[]};library=[{id:"test",filename:"x.pdf",page_count:1,block_count:4,translated_count:0}];blocks=[{id:"1-1",page:1,text:"one"},{id:"1-2",page:1,text:"two"},{id:"1-3",page:1,text:"three"},{id:"1-4",page:1,text:"four"}];mode="full";startFull()`,
    ctx
  );
  assert.deepEqual(
    requests.map((r) => r.id),
    ["1-1"]
  );
  vm.runInContext('selectBlock("1-4")', ctx);
  assert.deepEqual(
    requests.map((r) => r.id),
    ["1-1", "1-4"],
    "hover must start while first background job is pending"
  );
  requests[1].finish();
  await step();
  await step();
  assert.equal(vm.runInContext('cache.get("1-4")', ctx), "vi: 1-4");
  requests[0].finish();
  await step();
  await step();
  assert.deepEqual(
    requests.map((r) => r.id),
    ["1-1", "1-4", "1-2"]
  );
  vm.runInContext('selectBlock("1-4")', ctx);
  assert.equal(requests.length, 3, "cached hover cannot request again");
  vm.runInContext('setMode("focus")', ctx);
  requests[2].finish();
  await step();
  await step();
  assert.equal(requests.length, 3, "focus mode pauses background jobs");
  vm.runInContext('selectBlock("1-3")', ctx);
  assert.deepEqual(
    requests.map((r) => r.id),
    ["1-1", "1-4", "1-2", "1-3"]
  );
  requests[3].finish();
  await step();
  await step();
  assert.equal(vm.runInContext("cache.size", ctx), 4);
  assert.equal(nodes.get("progress-pct").textContent, "100%");
  assert.equal(
    nodes.get("stat-translated").textContent,
    4,
    "library statistics follow completed translations"
  );
  console.log(
    "PASS: priority hover, cache deduplication, pause, full progress, and live library statistics."
  );

  const glossary = { global: { AI: "AI" }, generated: null, overrides: {} };
  const calls = [];
  ctx.fetch = async (url, options = {}) => {
    const method = options.method || "GET";
    calls.push([method, url]);
    if (method === "POST") glossary.generated = { network: "mạng" };
    if (method === "PUT") glossary.overrides = JSON.parse(options.body);
    return { ok: true, json: async () => glossary };
  };
  const dialog = nodes.get("glossary-dialog") || document.getElementById("glossary-dialog");
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  await nodes.get("open-glossary").onclick();
  assert.equal(dialog.open, true);
  assert.equal(nodes.get("global-terms").textContent, "AI = AI");
  const custom = nodes.get("custom-terms");
  custom.value = "network = mạng lưới";
  await nodes.get("generate-glossary").onclick();
  assert.equal(nodes.get("generated-terms").textContent, "network = mạng");
  assert.equal(custom.value, "network = mạng lưới");
  await nodes.get("save-glossary").onclick();
  assert.deepEqual(glossary.overrides, { network: "mạng lưới" });
  custom.value = "missing separator";
  await nodes.get("save-glossary").onclick();
  assert.match(nodes.get("glossary-status").textContent, /Anh = Việt/);
  assert.deepEqual(calls, [
    ["GET", "/api/documents/test/glossary"],
    ["POST", "/api/documents/test/glossary/generate"],
    ["PUT", "/api/documents/test/glossary"],
  ]);
  nodes.get("close-glossary").onclick();
  assert.equal(dialog.open, false);
  console.log("PASS: glossary generation, user overrides and validation.");

  ctx.reopened = {
    id: "reopened",
    filename: "renamed.pdf",
    pages: [{ number: 1, width: 595, height: 842,
      blocks: [{ id: "1-1", page: 1, text: "one", rect: [0, 0, 1, 1] }] }],
    translations: { "1-1": "Bản dịch đã lưu" },
  };
  calls.length = 0;
  vm.runInContext('activateDocument(reopened); selectBlock("1-1")', ctx);
  assert.equal(nodes.get("translated-text").textContent, "Bản dịch đã lưu");
  assert.equal(nodes.get("progress-pct").textContent, "100%");
  assert.equal(calls.length, 0, "selecting a restored block must not request another translation");
  console.log("PASS: reopening a translated PDF restores text and progress without a request.");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
