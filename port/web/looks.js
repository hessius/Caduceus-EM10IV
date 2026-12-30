// The looks picker. looks.json (made by build_site.py) holds each look already packed as its
// 64-byte record and 16-byte extension, so a LOOKS.BIN is only a header plus the chosen ones.
import { apply, decode, fromFile, sample } from "./thumbs.js";

const CRC = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(...parts) {
  let c = 0xffffffff;
  for (const part of parts) for (const b of part) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const unhex = (s) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

// EP7B v4 container, as in port/scripts/emu_harness/make_looks_bin.py (test_web.py compares them).
export function looksBin(looks) {
  const n = looks.length;
  const out = new Uint8Array(64 + 80 * n);
  const view = new DataView(out.buffer);
  out.set([0x45, 0x50, 0x37, 0x42]); // "EP7B"
  view.setUint16(4, 4, true);
  view.setUint16(6, 64, true);
  view.setUint32(8, 1100, true);
  view.setUint32(12, 64 * n, true);
  out.set([0x5f, 0x2b, 0xfb, 0x36], 20);
  view.setUint16(24, n, true);
  view.setUint16(26, 64, true);
  view.setUint16(36, 16, true);
  looks.forEach((l, i) => {
    out.set(unhex(l.record), 64 + 64 * i);
    out.set(unhex(l.ext), 64 + 64 * n + 16 * i);
  });
  view.setUint32(32, crc32(out.subarray(64 + 64 * n)), true);
  view.setUint32(16, crc32(out.subarray(0, 16), out.subarray(20, 64 + 64 * n)), true);
  return out;
}

// EM10MOD/CURVES.BIN: the RGB curves of the looks that have them, in the same order. null if none does.
export function curvesBin(looks) {
  const records = unhex(looks.map((l) => l.curves ?? "0".repeat(16)).join(""));
  if (!records.some((b) => b)) return null;
  const out = new Uint8Array(16 + records.length);
  const view = new DataView(out.buffer);
  out.set([0x45, 0x31, 0x34, 0x43]); // "E14C"
  view.setUint16(4, 1, true);
  view.setUint16(6, looks.length, true);
  view.setUint32(8, crc32(records), true);
  out.set(records, 16);
  return out;
}

// The records of an existing LOOKS.BIN (v3 or v4).
export function readLooksBin(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const bad = () => { throw new Error("not a LOOKS.BIN this page can read"); };
  if (data.length < 64 || String.fromCharCode(...data.subarray(0, 4)) !== "EP7B") bad();
  const version = view.getUint16(4, true), n = view.getUint16(24, true);
  if ((version !== 3 && version !== 4) || n < 1 || n > 32 || data.length < 64 + (version === 4 ? 80 : 64) * n) bad();
  return Array.from({ length: n }, (_, i) => {
    const record = data.subarray(64 + 64 * i, 128 + 64 * i);
    const ext = version === 4 ? data.subarray(64 + 64 * n + 16 * i, 80 + 64 * n + 16 * i) : new Uint8Array(16);
    const name = String.fromCharCode(...record.subarray(48, 63)).split("\0")[0] || `Look ${i + 1}`;
    return { name, record: hex(record), ext: hex(ext) };
  });
}

const STORE = "caduceus-looks";

export async function setupLooks(onChange) {
  const $ = (id) => document.getElementById(id);
  const data = await (await fetch("looks.json", { cache: "no-cache" })).json();
  const all = data.looks.map((l) => ({ ...l, id: l.name }));
  const byId = new Map(all.map((l) => [l.id, l]));
  const defaults = all.filter((l) => l.default).map((l) => l.id);
  let pack = defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE))?.filter((n) => byId.has(n));
    if (saved?.length) pack = saved.slice(0, data.max);
  } catch { /* no storage: start from the default pack */ }
  let filter = "All";
  let view = "all";
  let url = null;
  let curvesUrl = null;
  let source = sample();
  let pictures = new Map();

  const shown = () => all.filter((l) => filter === "All" || l.group === filter);
  const chosen = () => pack.map((id) => byId.get(id));

  function picture(look) {
    const canvas = Object.assign(document.createElement("canvas"), { width: source.width, height: source.height });
    canvas.setAttribute("aria-hidden", "true");
    if (!pictures.has(look.id)) pictures.set(look.id, apply(source, decode(look), data.hueSign));
    canvas.getContext("2d").putImageData(pictures.get(look.id), 0, 0);
    return canvas;
  }

  function set(ids) {
    pack = ids.slice(0, data.max);
    // Looks from an opened file are not remembered: the page can't get them back on the next visit.
    try { localStorage.setItem(STORE, JSON.stringify(pack)); } catch { /* private mode */ }
    render();
    onChange();
  }

  function button(text, label, action, disabled) {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: text, className: "btn small", disabled });
    b.setAttribute("aria-label", label);
    b.addEventListener("click", action);
    return b;
  }

  function move(i, by) {
    const next = [...pack];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set(next);
  }

  function card(look) {
    const li = document.createElement("li");
    li.dataset.group = look.group;
    const label = document.createElement("label");
    const box = Object.assign(document.createElement("input"), { type: "checkbox", value: look.id });
    box.addEventListener("change", () => set(box.checked ? [...pack, look.id] : pack.filter((n) => n !== look.id)));
    const body = document.createElement("span");
    body.append(Object.assign(document.createElement("strong"), { textContent: look.name }),
      Object.assign(document.createElement("small"), { textContent: look.text }));
    label.append(box, picture(look), body);
    li.append(label);
    return li;
  }

  function slot(id, i) {
    const li = document.createElement("li");
    const look = byId.get(id);
    const tools = document.createElement("span");
    tools.className = "tools";
    tools.append(button("◀", `Move ${look.name} earlier`, () => move(i, -1), i === 0),
      button("▶", `Move ${look.name} later`, () => move(i, 1), i === pack.length - 1),
      button("✕", `Remove ${look.name}`, () => set(pack.filter((n) => n !== id))));
    const where = i < 30 ? "" : i === 30 ? " (Art menu only)" : " (not shown on the camera)";
    li.append(picture(look), Object.assign(document.createElement("strong"), { textContent: `${i + 1}. ${look.name}${where}` }), tools);
    return li;
  }

  function render() {
    for (const chip of $("look-filters").children) chip.setAttribute("aria-pressed", chip.textContent === filter);
    for (const li of $("look-list").children) {
      const box = li.querySelector("input");
      li.hidden = filter !== "All" && li.dataset.group !== filter;
      box.checked = pack.includes(box.value);
      box.disabled = !box.checked && pack.length >= data.max;
    }
    for (const tab of ["all", "pack"]) {
      $(`tab-${tab}`).setAttribute("aria-pressed", view === tab);
      $(`view-${tab}`).hidden = view !== tab;
    }
    $("tab-all").textContent = `All looks (${all.length})`;
    $("tab-pack").textContent = `Your LOOKS.BIN (${pack.length} of ${data.max})`;
    $("look-full").textContent = pack.length >= data.max
      ? `Your pack is full (${data.max} looks). Untick some, or use "Clear shown", to add others.`
      : `${pack.length} of ${data.max} looks picked.`;
    $("pack").replaceChildren(...(view === "pack" ? pack.map(slot) : []));
    if (url) URL.revokeObjectURL(url);
    url = pack.length ? URL.createObjectURL(new Blob([looksBin(chosen())])) : null;
    const dl = $("looks-download");
    dl.setAttribute("aria-disabled", !pack.length);
    if (url) dl.href = url;
    else dl.removeAttribute("href");
    if (curvesUrl) URL.revokeObjectURL(curvesUrl);
    const curves = curvesBin(chosen());
    curvesUrl = curves && URL.createObjectURL(new Blob([curves]));
    $("curves-download").hidden = !curves;
    if (curves) $("curves-download").href = curvesUrl;
  }

  function chips() {
    $("look-filters").replaceChildren(...["All", ...new Set(all.map((l) => l.group))].map(
      (group) => button(group, `Show ${group}`, () => { filter = group; render(); })));
  }
  const fill = () => $("look-list").replaceChildren(...all.map(card));

  $("tab-all").addEventListener("click", () => { view = "all"; render(); });
  $("tab-pack").addEventListener("click", () => { view = "pack"; render(); });
  $("looks-all").addEventListener("click", () => set([...pack, ...shown().map((l) => l.id).filter((n) => !pack.includes(n))]));
  $("looks-none").addEventListener("click", () => set(pack.filter((n) => !shown().some((l) => l.id === n))));
  $("looks-reset").addEventListener("click", () => set(defaults));
  $("photo").addEventListener("change", async () => {
    const file = $("photo").files[0];
    if (!file) return;
    try {
      source = await fromFile(file);
      pictures = new Map();
      fill();
      render();
      $("looks-note").textContent = "";
    } catch {
      $("looks-note").textContent = "That picture could not be opened. Try a JPEG or PNG.";
    }
  });
  $("open-looks").addEventListener("change", async () => {
    const file = $("open-looks").files[0];
    if (!file) return;
    try {
      const ids = readLooksBin(new Uint8Array(await file.arrayBuffer())).map((l) => {
        const same = all.find((x) => x.record === l.record && x.ext === l.ext);
        if (same) return same.id;
        let id = l.name;
        for (let i = 2; byId.has(id); i++) id = `${l.name} (${i})`;
        const look = { ...l, id, group: "Your file", text: "From the file you opened.", default: false };
        all.push(look);
        byId.set(id, look);
        return id;
      });
      chips();
      fill();
      view = "pack";
      set(ids);
      $("looks-note").textContent = `Opened ${ids.length} looks from your file.`;
    } catch (err) {
      $("looks-note").textContent = `Could not open the file: ${err.message}.`;
    }
    $("open-looks").value = "";
  });

  chips();
  fill();
  render();

  return { bytes: () => (pack.length ? looksBin(chosen()) : null), curves: () => curvesBin(chosen()) };
}
