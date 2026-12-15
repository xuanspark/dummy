"use strict";

const element = (id) => document.getElementById(id);
const identity = new URLSearchParams(location.search).get("id");
let file;
let currentPage = 1;
let stopSearch = false;
let searchResults = [];
let shownResults = 0;
let pendingResolve;

window.receivePage = (value) => { if (pendingResolve) pendingResolve(value); };

function readPage(page) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    pendingResolve = (value) => { pendingResolve = null; script.remove(); resolve(value); };
    script.onerror = () => { pendingResolve = null; script.remove(); reject(new Error(`第 ${page} 页读取失败`)); };
    script.src = `files/${file.id}/page-${page}.js`;
    document.body.append(script);
  });
}

function addRecord(record) {
  const article = document.createElement("article");
  article.id = `record-${record.number}`;
  const heading = document.createElement("h2");
  heading.textContent = `记录 ${record.number} · ${record.label}`;
  const summary = document.createElement("p");
  summary.className = "record-summary";
  summary.textContent = record.summary;
  article.append(heading, summary);
  if (record.error) {
    const warning = document.createElement("p");
    warning.className = "warning";
    warning.textContent = record.error;
    article.append(warning);
  }
  if (record.cells) {
    const table = document.createElement("table");
    const row = document.createElement("tr");
    for (const value of record.cells) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    table.append(row);
    article.append(table);
  } else {
    const pre = document.createElement("pre");
    pre.textContent = record.text;
    article.append(pre);
  }
  element("records").append(article);
}

function setBusy(busy) {
  for (const id of ["previous", "next", "go", "search", "reset"]) element(id).disabled = busy;
}

async function showPage(page) {
  if (!file || !file.pages) return;
  setBusy(true);
  currentPage = Math.min(file.pages, Math.max(1, page));
  element("status").textContent = "正在展开记录…";
  element("records").replaceChildren();
  element("more").hidden = true;
  try {
    const data = await readPage(currentPage);
    for (const record of data.records) addRecord(record);
    element("page").textContent = `${currentPage} / ${file.pages}`;
    element("jump").value = currentPage;
    element("status").textContent = `本页 ${data.records.length} 条，共 ${file.records.toLocaleString()} 条。可搜索整个文件的全部记录。`;
    const download = file.downloads[currentPage - 1];
    element("download").hidden = !download;
    if (download) element("download").href = `files/${file.id}/${download}`;
  } catch (error) {
    element("error").textContent = error.message;
  } finally {
    setBusy(false);
    element("previous").disabled = currentPage === 1;
    element("next").disabled = currentPage === file.pages;
  }
}

function showMore() {
  const next = searchResults.slice(shownResults, shownResults + 100);
  for (const record of next) addRecord(record);
  shownResults += next.length;
  element("more").hidden = shownResults >= searchResults.length;
}

async function searchAll() {
  const words = element("query").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return showPage(1);
  setBusy(true);
  stopSearch = false;
  element("cancel").hidden = false;
  element("download").hidden = true;
  element("records").replaceChildren();
  searchResults = [];
  shownResults = 0;
  let scanned = 0;
  try {
    for (let page = 1; page <= file.pages && !stopSearch; page += 1) {
      const data = await readPage(page);
      for (const record of data.records) {
        const haystack = `${record.label} ${record.summary} ${record.text}`.toLowerCase();
        if (words.every((word) => haystack.includes(word))) searchResults.push(record);
      }
      scanned = page;
      element("status").textContent = `正在搜索 ${page}/${file.pages} 页，已找到 ${searchResults.length.toLocaleString()} 条`;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    showMore();
    element("page").textContent = "全文搜索结果";
    element("status").textContent = `${stopSearch ? "已停止" : "搜索完成"}：检查 ${scanned}/${file.pages} 页，找到 ${searchResults.length.toLocaleString()} 条，每批展示100条。`;
  } catch (error) {
    element("error").textContent = error.message;
  } finally {
    element("cancel").hidden = true;
    setBusy(false);
  }
}

window.receiveCatalog = ({ files }) => {
  file = files.find((row) => row.id === identity);
  if (!file) { element("error").textContent = "没有找到文件，请返回索引重新选择。"; return; }
  element("title").textContent = file.path.split("/").pop();
  document.title = `${file.path.split("/").pop()} · 数据阅读`;
  element("path").textContent = file.path;
  element("info").textContent = `${(file.detected_format || file.type).toUpperCase()} · ${file.encoding} · ${file.records.toLocaleString()} 条记录 / 文本段 · 原件 SHA256：${file.sha256}`;
  element("original").href = file.source;
  if (file.formatted) {
    element("formatted").hidden = false;
    element("formatted").href = `files/${file.id}/${file.formatted}`;
  }
  element("jump").max = Math.max(1, file.pages);
  if (file.errors?.length) element("error").textContent = `原文件有 ${file.errors.length} 处格式异常，异常记录保留原文。`;
  if (file.detail) element("error").textContent = `原件含无法可靠解码的字节，以下按十六进制完整展示。${file.detail}`;
  if (file.pages) showPage(1);
  else element("status").textContent = "文件为空，没有记录。";
};

element("previous").addEventListener("click", () => showPage(currentPage - 1));
element("next").addEventListener("click", () => showPage(currentPage + 1));
element("go").addEventListener("click", () => showPage(Number(element("jump").value) || 1));
element("search").addEventListener("click", searchAll);
element("cancel").addEventListener("click", () => { stopSearch = true; });
element("reset").addEventListener("click", () => { element("query").value = ""; showPage(1); });
element("more").addEventListener("click", showMore);
