"use strict";

let catalog = [];
let currentPage = 1;
const pageSize = 80;
const element = (id) => document.getElementById(id);

function sizeLabel(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function appendText(parent, value, className = "") {
  const node = document.createElement("div");
  node.textContent = value;
  node.className = className;
  parent.append(node);
}

function render() {
  const words = element("query").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const type = element("type").value;
  const scope = element("scope").value;
  const state = element("state").value;
  const filtered = catalog.filter((row) => {
    const text = `${row.path} ${row.first_time || ""} ${row.last_time || ""}`.toLowerCase();
    return words.every((word) => text.includes(word)) && (!type || row.type === type)
      && (!scope || (scope === "tracked" ? row.tracked : !row.tracked))
      && (!state || (state === "reader" ? row.reader : state === "error" ? row.errors?.length || row.detail : !row.reader));
  });
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  currentPage = Math.min(currentPage, pages);
  element("files").replaceChildren();
  for (const row of filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)) {
    const tr = document.createElement("tr");
    const cells = Array.from({ length: 5 }, () => document.createElement("td"));
    appendText(cells[0], row.path.split("/").pop(), "filename");
    appendText(cells[0], row.path, "muted path");
    appendText(cells[1], `${row.type.toUpperCase()} · ${sizeLabel(row.bytes)}`);
    appendText(cells[1], row.tracked ? "已跟踪" : "仅本地", "muted");
    appendText(cells[2], row.records ? `${row.records.toLocaleString()} 条 / ${row.pages} 页` : "—");
    if (row.first_time) appendText(cells[2], row.first_time, "muted");
    if (row.last_time && row.last_time !== row.first_time) appendText(cells[2], `至 ${row.last_time}`, "muted");
    appendText(cells[3], row.state, row.errors?.length || row.detail ? "warning" : "");
    for (const [label, href] of [["展开阅读", row.reader], ["原始文件", row.source]]) {
      if (!href) continue;
      const link = document.createElement("a");
      link.textContent = label;
      link.href = href;
      cells[4].append(link, document.createElement("br"));
    }
    tr.append(...cells);
    element("files").append(tr);
  }
  element("count").textContent = `找到 ${filtered.length.toLocaleString()} 个文件`;
  element("page").textContent = `${currentPage} / ${pages}`;
  element("previous").disabled = currentPage === 1;
  element("next").disabled = currentPage === pages;
}

window.receiveCatalog = ({ summary, files }) => {
  catalog = files;
  element("summary").textContent = `${summary.files.toLocaleString()} 个文件 · ${summary.readers.toLocaleString()} 份阅读版 · ${summary.records.toLocaleString()} 条记录 / 文本段 · ${sizeLabel(summary.source_bytes)} 原始资料`;
  for (const type of [...new Set(files.map((row) => row.type))].sort()) {
    const option = document.createElement("option");
    option.value = type;
    option.textContent = type.toUpperCase();
    element("type").append(option);
  }
  render();
};

for (const id of ["query", "type", "scope", "state"]) {
  element(id).addEventListener("input", () => { currentPage = 1; render(); });
}
element("previous").addEventListener("click", () => { currentPage -= 1; render(); });
element("next").addEventListener("click", () => { currentPage += 1; render(); });
