import { setupLooks } from "./looks.js";

const $ = (id) => document.getElementById(id);

// What each build option does. An option the builder offers but this list lacks shows the builder's own wording.
const OPTIONS = {
  color_creator: ["Color Creator looks", "A second way to use each look, for colour only: turn the Hue wheel in Color Creator. No grain or glow. Off: looks are only in the Art menu."],
  video_rot: ["Upright vertical videos", "Clips filmed with the camera on its side or upside down play the right way up on computers and phones."],
  movie_4k_150: ["4K at 150 Mbit/s", "Records 4K at a higher bitrate than the usual 100. Needs a V30 card. Such clips can stutter when played in the camera."],
  border: ["Photo borders", "White or black frames on your JPEGs, in five widths. Nothing changes until you pick one in the Art menu."],
  xpan: ["XPan and 21:9 formats", "Two ultra-wide photo formats, 65:24 and 21:9, with matching live view."],
  movie_log: ["Log video", "In movie mode, Picture Mode Muted records a flat picture for colour grading. Muted photos are not affected."],
  ir_swap: ["IR swap", "For infrared-converted cameras only. Adds a camera setting, off until you switch it on, that swaps red and blue."],
  panapring: ["Panasonic/Leica aperture ring", "The lens aperture ring sets the aperture in A and M modes. Tried on a camera only with the DJI 15 mm."],
  lv_bloom: ["Bloom preview in live view", "Shows a look's Bloom glow before you shoot. Live view then runs at 30 instead of 60 frames per second. Photos get the glow either way."],
  crash_log: ["Crash logger", "After a crash, saves a small file on the card to help find the cause. Writes nothing otherwise."],
};

let worker = null;
const pending = new Map();
let nextId = 0;
let busy = false;
let ready = false;
let buildable = true;
let zipUrl = null;
let looks = null;

function call(type, extra) {
  return new Promise((resolve, reject) => {
    pending.set(++nextId, { resolve, reject });
    worker.postMessage({ id: nextId, type, ...extra });
  });
}

function status(text, bad = false) {
  $("status").textContent = text;
  $("status").className = bad ? "bad" : "";
}
const boxes = () => [...document.querySelectorAll("#options input")];
const choice = () => Object.fromEntries(boxes().map((i) => [i.name, i.checked]));
const updateButton = () => {
  const hasLooks = !looks || looks.bytes();
  $("build-btn").disabled = busy || !ready || !buildable || !$("stock").files.length || !hasLooks;
};

function clearResult() {
  $("result").hidden = true;
  if (ready && !busy) status("");
  updateButton();
}

async function refresh() {
  const res = await call("check", { choice: choice() });
  buildable = res.ok;
  for (const box of boxes()) {
    const locked = res.locked.includes(box.name);
    box.disabled = locked;
    box.closest("label").classList.toggle("locked", locked);
  }
  clearResult();
}

// The builder is about 10 MB, so it loads only when someone gets near it.
async function start() {
  if (worker) return;
  worker = new Worker("worker.js", { type: "module" });
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) p.reject(new Error(data.error));
    else p.resolve(data.result);
  };
  worker.onerror = () => status("The builder could not start. Try a current version of Chrome, Edge, Firefox or Safari.", true);
  status("Loading the builder (about 10 MB, once)…");
  try {
    const info = await call("options");
    $("options").replaceChildren(...info.options.map((o) => {
      const [title, text] = OPTIONS[o.key] ?? [o.label, ""];
      const label = document.createElement("label");
      const box = Object.assign(document.createElement("input"), { type: "checkbox", name: o.key, checked: o.default });
      box.addEventListener("change", refresh);
      const body = document.createElement("span");
      body.append(Object.assign(document.createElement("strong"), { textContent: title }),
        Object.assign(document.createElement("small"), { textContent: text }));
      label.append(box, body);
      return label;
    }));
    await refresh();
    ready = true;
    updateButton();
    status(`Ready: ${info.tag} (source ${info.commit.slice(0, 7)}).`);
  } catch (err) {
    status(`The builder could not start: ${err.message}`, true);
  }
}

function fileChosen() {
  const file = $("stock").files[0];
  $("file-name").textContent = file ? file.name : "Choose the firmware file, or drop it here";
  clearResult();
  start();
}
$("stock").addEventListener("change", fileChosen);
$("usb-charging").addEventListener("change", clearResult);
for (const type of ["dragover", "drop"]) {
  // A file dropped next to the box must not replace the page.
  window.addEventListener(type, (e) => e.preventDefault());
}
$("drop").addEventListener("dragover", () => $("drop").classList.add("over"));
$("drop").addEventListener("dragleave", () => $("drop").classList.remove("over"));
$("drop").addEventListener("drop", (e) => {
  $("drop").classList.remove("over");
  if (busy || !e.dataTransfer.files.length) return;
  $("stock").files = e.dataTransfer.files;
  fileChosen();
});

// The one-click download needs the helper in firmware-link/; its address is set in index.html.
if ($("fw-link").dataset.helper) {
  $("fw-link").href = $("fw-link").dataset.helper;
  $("fw-one-click").hidden = false;
}

$("copy-cmd").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("fw-cmd").textContent);
    $("copy-cmd").textContent = "Copied";
  } catch {
    getSelection().selectAllChildren($("fw-cmd"));
  }
});

$("build-btn").addEventListener("click", async () => {
  busy = true;
  updateButton();
  $("result").hidden = true;
  status("Checking your file and building. This can take a minute or two…");
  try {
    const res = await call("build", { file: $("stock").files[0], choice: choice(), looks: looks?.bytes() ?? null,
      curves: looks?.curves() ?? null,
      usb: $("usb-charging").checked });
    $("log").textContent = res.log;
    $("result").hidden = false;
    $("ok").hidden = res.status !== 0;
    $("log-box").open = res.status !== 0;
    if (res.status === 0) {
      if (zipUrl) URL.revokeObjectURL(zipUrl);
      zipUrl = URL.createObjectURL(res.zip);
      $("download").href = zipUrl;
      $("sums").textContent = res.sums;
      status("Built. Download the zip below.");
    } else {
      status("Nothing was built. The reason is in the log below.", true);
    }
  } catch (err) {
    status(`The build failed: ${err.message}`, true);
  }
  busy = false;
  updateButton();
});

new IntersectionObserver((entries, observer) => {
  if (entries.some((e) => e.isIntersecting)) {
    observer.disconnect();
    start();
  }
}, { rootMargin: "300px" }).observe($("build"));

// A look change makes an earlier download out of date.
setupLooks(clearResult).then((l) => { looks = l; updateButton(); })
  .catch((err) => { $("look-list").textContent = `The looks list could not load: ${err.message}. The default pack will be used.`; });
