// The looks picker. looks.json (made by build_site.py) holds each look already packed as its
// 64-byte record and 16-byte extension, so a LOOKS.BIN is only a header plus the chosen ones.
const CRC = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(...parts) {
  let c = 0xffffffff;
  for (const part of parts) for (const b of part) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16));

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

const STORE = "caduceus-looks";

export async function setupLooks(onChange) {
  const $ = (id) => document.getElementById(id);
  const data = await (await fetch("looks.json", { cache: "no-cache" })).json();
  const byName = new Map(data.looks.map((l) => [l.name, l]));
  const defaults = data.looks.filter((l) => l.default).map((l) => l.name);
  let pack = defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE))?.filter((n) => byName.has(n));
    if (saved?.length) pack = saved.slice(0, data.max);
  } catch { /* no storage: start from the default pack */ }
  let filter = "All";
  let url = null;

  const shown = () => data.looks.filter((l) => filter === "All" || l.group === filter);
  const chosen = () => pack.map((n) => byName.get(n));

  function set(names) {
    pack = names.slice(0, data.max);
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

  function render() {
    for (const chip of $("look-filters").children) chip.setAttribute("aria-pressed", chip.textContent === filter);
    for (const li of $("look-list").children) {
      const box = li.querySelector("input");
      li.hidden = filter !== "All" && li.dataset.group !== filter;
      box.checked = pack.includes(box.value);
      box.disabled = !box.checked && pack.length >= data.max;
    }
    $("look-count").textContent = `${pack.length} of ${data.max} looks`;
    $("look-full").textContent = pack.length >= data.max
      ? `Your pack is full (${data.max} looks). Untick some, or use "Clear shown", to add others.`
      : `${pack.length} of ${data.max} looks picked.`;
    $("pack").replaceChildren(...pack.map((name, i) => {
      const li = document.createElement("li");
      li.append(Object.assign(document.createElement("span"), { textContent: `${i + 1}. ${name}` }),
        button("↑", `Move ${name} up`, () => move(i, -1), i === 0),
        button("↓", `Move ${name} down`, () => move(i, 1), i === pack.length - 1),
        button("✕", `Remove ${name}`, () => set(pack.filter((n) => n !== name))));
      return li;
    }));
    if (url) URL.revokeObjectURL(url);
    url = pack.length ? URL.createObjectURL(new Blob([looksBin(chosen())])) : null;
    const dl = $("looks-download");
    dl.setAttribute("aria-disabled", !pack.length);
    if (url) dl.href = url;
    else dl.removeAttribute("href");
  }

  for (const group of ["All", ...new Set(data.looks.map((l) => l.group))]) {
    const chip = button(group, `Show ${group}`, () => { filter = group; render(); });
    $("look-filters").append(chip);
  }
  for (const look of data.looks) {
    const li = document.createElement("li");
    li.dataset.group = look.group;
    const label = document.createElement("label");
    const box = Object.assign(document.createElement("input"), { type: "checkbox", value: look.name });
    box.addEventListener("change", () => set(box.checked ? [...pack, look.name] : pack.filter((n) => n !== look.name)));
    const text = document.createElement("span");
    text.append(Object.assign(document.createElement("strong"), { textContent: look.name }),
      Object.assign(document.createElement("small"), { textContent: look.text }));
    label.append(box, text);
    li.append(label);
    $("look-list").append(li);
  }
  $("looks-all").addEventListener("click", () => set([...pack, ...shown().map((l) => l.name).filter((n) => !pack.includes(n))]));
  $("looks-none").addEventListener("click", () => set(pack.filter((n) => !shown().some((l) => l.name === n))));
  $("looks-reset").addEventListener("click", () => set(defaults));
  render();

  return { bytes: () => (pack.length ? looksBin(chosen()) : null) };
}
