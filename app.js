const bnkInput = document.getElementById("bnkInput");
const replacementInput = document.getElementById("replacementInput");
const wemSelect = document.getElementById("wemSelect");
const buildButton = document.getElementById("buildButton");
const wemList = document.getElementById("wemList");
const emptyState = document.getElementById("emptyState");
const replacementInfo = document.getElementById("replacementInfo");

let bank = null;
let replacementFile = null;

function readU32(view, offset) {
  return view.getUint32(offset, true);
}

function align(value, alignment = 16) {
  return Math.ceil(value / alignment) * alignment;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function parseBank(arrayBuffer, fileName) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const chunks = [];
  let didxIndex = -1;
  let dataIndex = -1;
  let pos = 0;

  while (pos + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.slice(pos, pos + 4));
    const size = readU32(view, pos + 4);
    const payloadStart = pos + 8;
    const end = payloadStart + size;

    if (end > bytes.length) {
      throw new Error(`Invalid BNK: chunk ${id} exceeds file size.`);
    }

    const payload = bytes.slice(payloadStart, end);
    chunks.push({ id, payload });

    if (id === "DIDX") didxIndex = chunks.length - 1;
    if (id === "DATA") dataIndex = chunks.length - 1;

    pos = end;
  }

  if (didxIndex < 0 || dataIndex < 0) {
    throw new Error("This BNK has no DIDX/DATA chunks.");
  }

  const didx = chunks[didxIndex].payload;
  const data = chunks[dataIndex].payload;

  if (didx.length % 12 !== 0) {
    throw new Error("Invalid DIDX size.");
  }

  const entries = [];
  const didxView = new DataView(didx.buffer, didx.byteOffset, didx.byteLength);

  for (let i = 0; i < didx.length; i += 12) {
    const id = didxView.getUint32(i, true);
    const offset = didxView.getUint32(i + 4, true);
    const size = didxView.getUint32(i + 8, true);

    if (offset + size > data.length) {
      throw new Error(`Invalid WEM entry ${id}.`);
    }

    entries.push({
      id,
      offset,
      size,
      bytes: data.slice(offset, offset + size)
    });
  }

  return { fileName, chunks, didxIndex, dataIndex, entries, originalSize: bytes.length };
}

function downloadBytes(bytes, fileName, mime = "application/octet-stream") {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderBank() {
  document.getElementById("bnkName").textContent = bank.fileName;
  document.getElementById("bnkSize").textContent = formatBytes(bank.originalSize);
  document.getElementById("wemCount").textContent = bank.entries.length;
  document.getElementById("bnkInfo").classList.remove("hidden");

  emptyState.style.display = "none";
  wemList.innerHTML = "";
  wemSelect.innerHTML = "";

  bank.entries.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "wem-item";

    const meta = document.createElement("div");
    meta.className = "wem-meta";
    meta.innerHTML = `<strong>WEM ID ${entry.id}</strong><span>${formatBytes(entry.size)}</span>`;

    const button = document.createElement("button");
    button.className = "secondary";
    button.textContent = "Extract";
    button.addEventListener("click", () => {
      downloadBytes(entry.bytes, `${entry.id}.wem`);
    });

    row.append(meta, button);
    wemList.appendChild(row);

    const option = document.createElement("option");
    option.value = entry.id;
    option.textContent = `${entry.id} — ${formatBytes(entry.size)}`;
    wemSelect.appendChild(option);
  });

  wemSelect.disabled = bank.entries.length === 0;
  replacementInput.disabled = bank.entries.length === 0;
  updateBuildState();
}

function updateBuildState() {
  buildButton.disabled = !(bank && replacementFile && wemSelect.value);
}

function buildModifiedBank() {
  const targetId = Number(wemSelect.value);
  const replacement = new Uint8Array(replacementFile);

  const rebuiltEntries = [];
  let dataLength = 0;

  for (const entry of bank.entries) {
    dataLength = align(dataLength, 16);
    const content = entry.id === targetId ? replacement : entry.bytes;
    rebuiltEntries.push({
      id: entry.id,
      offset: dataLength,
      size: content.length,
      bytes: content
    });
    dataLength += content.length;
  }

  const newData = new Uint8Array(dataLength);
  for (const entry of rebuiltEntries) {
    newData.set(entry.bytes, entry.offset);
  }

  const newDidx = new Uint8Array(rebuiltEntries.length * 12);
  const didxView = new DataView(newDidx.buffer);
  rebuiltEntries.forEach((entry, index) => {
    const p = index * 12;
    didxView.setUint32(p, entry.id, true);
    didxView.setUint32(p + 4, entry.offset, true);
    didxView.setUint32(p + 8, entry.size, true);
  });

  const chunks = bank.chunks.map((chunk, index) => {
    if (index === bank.didxIndex) return { id: chunk.id, payload: newDidx };
    if (index === bank.dataIndex) return { id: chunk.id, payload: newData };
    return { id: chunk.id, payload: chunk.payload };
  });

  const total = chunks.reduce((sum, chunk) => sum + 8 + chunk.payload.length, 0);
  const output = new Uint8Array(total);
  const outputView = new DataView(output.buffer);
  let pos = 0;

  for (const chunk of chunks) {
    for (let i = 0; i < 4; i++) output[pos + i] = chunk.id.charCodeAt(i);
    outputView.setUint32(pos + 4, chunk.payload.length, true);
    output.set(chunk.payload, pos + 8);
    pos += 8 + chunk.payload.length;
  }

  const stem = bank.fileName.replace(/\.bnk$/i, "");
  downloadBytes(output, `${stem}_custom.bnk`);
}

bnkInput.addEventListener("change", async () => {
  const file = bnkInput.files[0];
  if (!file) return;

  try {
    bank = parseBank(await file.arrayBuffer(), file.name);
    renderBank();
  } catch (error) {
    bank = null;
    alert(error.message);
  }
});

replacementInput.addEventListener("change", async () => {
  const file = replacementInput.files[0];
  if (!file) {
    replacementFile = null;
    replacementInfo.textContent = "No replacement WEM selected.";
    updateBuildState();
    return;
  }

  replacementFile = await file.arrayBuffer();
  replacementInfo.textContent = `${file.name} — ${formatBytes(file.size)}`;
  updateBuildState();
});

wemSelect.addEventListener("change", updateBuildState);
buildButton.addEventListener("click", buildModifiedBank);
