const $ = (id) => document.getElementById(id);
const worker = new Worker("worker.js", { type: "module" });
const pending = new Map();
let nextId = 0;
let busy = false;
let buildable = true;
let zipUrl = null;

function call(type, extra) {
  return new Promise((resolve, reject) => {
    pending.set(++nextId, { resolve, reject });
    worker.postMessage({ id: nextId, type, ...extra });
  });
}
worker.onmessage = ({ data }) => {
  const p = pending.get(data.id);
  pending.delete(data.id);
  if (data.error) p.reject(new Error(data.error));
  else p.resolve(data.result);
};
worker.onerror = () => status("The builder could not start. Try a current version of Chrome, Edge, Firefox or Safari.", true);

function status(text, bad = false) {
  $("status").textContent = text;
  $("status").className = bad ? "bad" : "";
}
const boxes = () => [...document.querySelectorAll("#options input")];
const choice = () => Object.fromEntries(boxes().map((i) => [i.name, i.checked]));
const updateButton = () => {
  $("build").disabled = busy || !buildable || !$("stock").files.length || !boxes().length;
};

async function refresh() {
  const res = await call("check", { choice: choice() });
  buildable = res.ok;
  for (const box of boxes()) {
    const locked = res.locked.includes(box.name);
    box.disabled = locked;
    box.closest("label").classList.toggle("locked", locked);
  }
  updateButton();
}

async function start() {
  status("Loading the builder (about 10 MB, once)…");
  const info = await call("options");
  for (const tag of document.querySelectorAll(".tag")) tag.textContent = info.tag;
  for (const o of info.options) {
    const label = document.createElement("label");
    const box = Object.assign(document.createElement("input"), { type: "checkbox", name: o.key, checked: o.default });
    box.addEventListener("change", refresh);
    label.append(box, ` ${o.label}`);
    $("options").append(label);
  }
  await refresh();
  status(`Ready: ${info.tag} (source ${info.commit.slice(0, 7)}).`);
}

$("stock").addEventListener("change", updateButton);
$("build").addEventListener("click", async () => {
  busy = true;
  updateButton();
  $("result").hidden = true;
  status("Checking your file and building. This can take a minute or two…");
  try {
    const res = await call("build", { file: $("stock").files[0], choice: choice() });
    $("log").textContent = res.log;
    $("result").hidden = false;
    $("ok").hidden = res.status !== 0;
    if (res.status === 0) {
      if (zipUrl) URL.revokeObjectURL(zipUrl);
      zipUrl = URL.createObjectURL(res.zip);
      $("download").href = zipUrl;
      $("sums").textContent = res.sums;
      status("Built. Download the zip below.");
    } else {
      status("Nothing was built. The reason is below.", true);
    }
  } catch (err) {
    status(`The build failed: ${err.message}`, true);
  }
  busy = false;
  updateButton();
});

start().catch((err) => status(`The builder could not start: ${err.message}`, true));
