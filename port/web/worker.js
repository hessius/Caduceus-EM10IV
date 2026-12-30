// Python (Pyodide) runs here so the page stays responsive during the build.
import { loadPyodide } from "./pyodide/pyodide.mjs";

const ready = (async () => {
  const py = await loadPyodide({ indexURL: new URL("./pyodide/", import.meta.url).href });
  const res = await fetch("./builder.zip", { cache: "no-cache" });
  if (!res.ok) throw new Error(`builder.zip: HTTP ${res.status}`);
  py.unpackArchive(await res.arrayBuffer(), "zip", { extractDir: "/repo" });
  py.runPython("import sys; sys.path.insert(0, '/repo')");
  return { py, glue: py.pyimport("glue") };
})();

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    const { py, glue } = await ready;
    if (type === "options") {
      postMessage({ id, result: JSON.parse(glue.options()) });
    } else if (type === "check") {
      postMessage({ id, result: JSON.parse(glue.check(JSON.stringify(data.choice))) });
    } else if (type === "build") {
      py.FS.writeFile("/tmp/stock.BIN", new Uint8Array(await data.file.arrayBuffer()));
      if (data.looks) py.FS.writeFile("/tmp/LOOKS.BIN", data.looks);
      if (data.curves) py.FS.writeFile("/tmp/CURVES.BIN", data.curves);
      let result;
      try {
        result = JSON.parse(glue.build("/tmp/stock.BIN", JSON.stringify(data.choice), "/tmp/out.zip",
                                       data.looks ? "/tmp/LOOKS.BIN" : "",
                                       !!data.usb,
                                       data.curves ? "/tmp/CURVES.BIN" : ""));
      } finally {
        py.FS.unlink("/tmp/stock.BIN");
      }
      if (result.status === 0) {
        result.zip = new Blob([py.FS.readFile("/tmp/out.zip")], { type: "application/zip" });
        py.FS.unlink("/tmp/out.zip");
      }
      postMessage({ id, result });
    }
  } catch (err) {
    postMessage({ id, error: String(err && err.message ? err.message : err) });
  }
};
