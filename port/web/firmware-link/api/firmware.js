// Sends the visitor to OM's own download of the official E-M10 IV 1.1 firmware.
//
// OM's update server answers with a link that expires after a few minutes, and browsers don't let the web
// page ask for it (no CORS header). This function asks, then redirects. The firmware goes straight from OM
// to the visitor; it never passes through here, and nothing about the visitor is sent to OM.
const FILE = "OLY_E_140_1100_0000_0000.BIN";
const UPDATE_SERVER = "https://fw01.om-digitalsolutions.net/ww_inform/fcache.do";
const DOWNLOADS = "https://dl01.om-digitalsolutions.net/";

// The same request as the command in the README.
const REQUEST = '<?xml version="1.0"?><firmware_demand><revision>0001</revision><mac_address>00-00-00-00-80-D6</mac_address>'
  + "<time>20260101000000</time><language>ENU</language><application>FWUT</application><type>0000</type>"
  + "<version>00005000</version><os>WIN</os><country_code>0001</country_code><hardwares><firmup_mode>0</firmup_mode>"
  + "<hardware_info><hard_code>OLYE140000000000</hard_code><firmware_version>00001000</firmware_version>"
  + "<serial_no>V5PF30000</serial_no><default_languages><code>ENU</code></default_languages></hardware_info>"
  + "</hardwares></firmware_demand>";

function problem(text) {
  return new Response(`${text}\nUse the terminal command on the builder page instead.\n`,
    { status: 502, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET() {
  let xml;
  try {
    const res = await fetch(UPDATE_SERVER, {
      method: "POST",
      headers: { "content-type": "text/xml", "user-agent": "Olympus" },
      body: REQUEST,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return problem(`OM's update server answered HTTP ${res.status}.`);
    xml = await res.text();
  } catch {
    return problem("OM's update server could not be reached.");
  }
  const url = xml.match(/<url>([^<]+)<\/url>/)?.[1].replaceAll("&amp;", "&");
  // Only ever redirect to OM's download host, and only to the one file the builder accepts.
  if (!url?.startsWith(DOWNLOADS) || !url.split("?")[0].endsWith(`/${FILE}`)) {
    return problem(`OM's update server no longer offers ${FILE}.`);
  }
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store" } });
}
