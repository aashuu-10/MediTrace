// Where the backend lives.
// The phone cannot reach "localhost" on your computer, so we use your
// computer's Wi-Fi address. If your Wi-Fi address changes, update it here.
const BASE = import.meta.env.VITE_API_URL || "http://10.191.235.237:8000";
const RECALL_KEY = "meditrace.recalled";


// A simple error type, so the screens can tell "no internet" apart from other errors
export class ApiError extends Error {
  constructor(message, { status = 0, network = false } = {}) {
    super(message);
    this.status = status;
    this.network = network;
  }
}


function extractMessage(data) {
  if (typeof data?.detail === "string") return data.detail;
  if (Array.isArray(data?.detail)) return data.detail.map((d) => d.msg).join("; ");
  return null;
}


// Sends a request and returns the JSON reply, or throws an ApiError
async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, options);
  } catch {
    throw new ApiError("Network error", { network: true });
  }


  let data = null;
  try {
    data = await res.json();
  } catch {
    // The reply was not JSON
  }


  if (!res.ok) {
    throw new ApiError(extractMessage(data) || `Request failed (${res.status})`, {
      status: res.status,
    });
  }
  return data;
}


// Asks the backend to check a pack
export function verifyPack({ qr, seal, city, lat, lng, photo }) {
  const fd = new FormData();
  fd.append("qr_payload", qr);
  fd.append("seal_code", seal || "");
  fd.append("city", city || "");
  fd.append("lat", lat ?? "");
  fd.append("lng", lng ?? "");
  if (photo) fd.append("photo", photo);
  return request("/verify", { method: "POST", body: fd });
}


// Sends a report about a suspect pack
export function reportPack({ serial, city, lat, lng, note, photo }) {
  const fd = new FormData();
  fd.append("serial", serial || "");
  fd.append("city", city || "");
  fd.append("lat", lat ?? "");
  fd.append("lng", lng ?? "");
  fd.append("note", note || "");
  if (photo) fd.append("photo", photo);
  return request("/reports", { method: "POST", body: fd });
}


// Downloads the list of recalled batches and saves it on the phone,
// so basic checks still work without internet
export async function syncRecalled() {
  const codes = await request("/sync/recalled");
  localStorage.setItem(
    RECALL_KEY,
    JSON.stringify({ codes, updatedAt: new Date().toISOString() })
  );
  return codes;
}


export function getRecalledCache() {
  try {
    return JSON.parse(localStorage.getItem(RECALL_KEY)) || { codes: [], updatedAt: null };
  } catch {
    return { codes: [], updatedAt: null };
  }
}


// Used when there is no internet. It can only check the saved recall list.
export function offlineCheck(parsed, t) {
  const { codes } = getRecalledCache();
  const hit = codes.find((code) => parsed.serial.startsWith(code + "-"));


  if (hit) {
    return {
      verdict: "RED",
      score: 0,
      summary: t.offlineRecalled(hit),
      layers: [],
      journey: [],
      offline: true,
    };
  }
  return {
    verdict: "AMBER",
    score: 0,
    summary: t.offlineUnknown,
    layers: [],
    journey: [],
    offline: true,
  };
}


// ---------- Manufacturer dashboard ----------


// The token proves who is logged in. It's sent with each dashboard request.
function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}


export function managerLogin(username, password) {
  const fd = new FormData();
  fd.append("username", username);
  fd.append("password", password);
  return request("/auth/login", { method: "POST", body: fd });
}


export function listBatches(token) {
  return request("/batches", { headers: authHeader(token) });
}


export function createBatch(token, { code, productId, count }) {
  const fd = new FormData();
  fd.append("code", code);
  fd.append("product_id", productId);
  fd.append("count", count);
  return request("/batches", { method: "POST", body: fd, headers: authHeader(token) });
}


export function recordHandover(token, { code, step, location }) {
  const fd = new FormData();
  fd.append("step", step);
  fd.append("location", location);
  return request(`/batches/${encodeURIComponent(code)}/handover`, {
    method: "POST",
    body: fd,
    headers: authHeader(token),
  });
}


export function recallBatch(token, code) {
  return request(`/batches/${encodeURIComponent(code)}/recall`, {
    method: "POST",
    headers: authHeader(token),
  });
}


// ---------- Regulator hotspots ----------
export function getHotspots(token) {
  return request("/reports/hotspots", { headers: authHeader(token) });
}