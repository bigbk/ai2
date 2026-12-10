import { API_BASE_URL } from "./config.js";

const AUTH_TOKEN_KEY = "linksai_auth_token";
const CLIENT_ID_KEY = "linksai_client_id";

let memoryClientId = "";

/**
 * Persist a per-browser client ID so backend rate limiting isolates individual coworkers
 * behind shared corporate VPN egress IPs without tracking cross-site identities.
 */
export function getClientId() {
    if (memoryClientId) return memoryClientId;
    try {
        let cid = localStorage.getItem(CLIENT_ID_KEY) || "";
        if (!/^[A-Za-z0-9_-]{12,48}$/.test(cid)) {
            const raw = (crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
            cid = `web_${raw}`.slice(0, 40);
            localStorage.setItem(CLIENT_ID_KEY, cid);
        }
        memoryClientId = cid;
        return cid;
    } catch {
        memoryClientId = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        return memoryClientId;
    }
}

export function getAuthToken() {
    try {
        return localStorage.getItem(AUTH_TOKEN_KEY) || "";
    } catch {
        return "";
    }
}

export function setAuthToken(token) {
    try {
        if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
        else localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
        // Ignore private-mode storage restrictions
    }
}

export function clearAuthToken() {
    setAuthToken("");
}

/**
 * Fetch JSON from the backend API with browser client ID, auth token, timeout, and normalized errors.
 */
export async function fetchApiJson(path, timeoutMs = 75000, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const headers = { ...(options.headers || {}) };
    headers["X-Client-Id"] = headers["X-Client-Id"] || getClientId();
    const token = getAuthToken();
    if (token && !headers.Authorization) {
        headers.Authorization = `Bearer ${token}`;
    }

    try {
        const resp = await fetch(`${API_BASE_URL}${path}`, {
            method: options.method || "GET",
            headers,
            body: options.body,
            signal: controller.signal,
        });
        const contentType = resp.headers.get("content-type") || "";
        const payload = contentType.includes("application/json")
            ? await resp.json()
            : await resp.text();

        if (!resp.ok) {
            if (resp.status === 401 && !options.skipAuthClear) {
                clearAuthToken();
                window.dispatchEvent(new CustomEvent("linksai:auth-required", { detail: payload?.detail || "" }));
            }
            const msg =
                typeof payload === "object" && payload?.detail
                    ? payload.detail
                    : `Request failed (HTTP ${resp.status})`;
            const err = new Error(msg);
            err.status = resp.status;
            throw err;
        }
        return payload;
    } catch (err) {
        if (err.name === "AbortError") {
            throw new Error("The factory lookup took too long to respond. Please try again.");
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

export async function loginWithPasscode(passcode) {
    const data = await fetchApiJson("/api/v1/auth/login", 15000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
        skipAuthClear: true,
    });
    if (data?.token) setAuthToken(data.token);
    return data;
}

export function getServiceUrl(service, vin, params = {}) {
    const merged = { ...params, cid: getClientId() };
    const token = getAuthToken();
    if (token && !merged.t) merged.t = token;
    const qs = new URLSearchParams(merged).toString();
    const suffix = qs ? `?${qs}` : "";
    return `${API_BASE_URL}/api/v1/${encodeURIComponent(service)}/${encodeURIComponent(vin)}${suffix}`;
}

export function getActionUrl(actionId, params = {}) {
    const merged = { ...params, cid: getClientId() };
    const token = getAuthToken();
    if (token && !merged.t) merged.t = token;
    const qs = new URLSearchParams(merged).toString();
    return `${API_BASE_URL}/api/v1/actions/${encodeURIComponent(actionId)}?${qs}`;
}

export function getProxyPdfUrl(pdfUrl, ocr = false) {
    const merged = { url: pdfUrl, ocr: ocr ? "1" : "0", cid: getClientId() };
    const token = getAuthToken();
    if (token) merged.t = token;
    const qs = new URLSearchParams(merged).toString();
    return `${API_BASE_URL}/api/v1/proxy/pdf?${qs}`;
}

export function getProxyOcrUrl(filename = "document.pdf") {
    const merged = { filename, cid: getClientId() };
    const token = getAuthToken();
    if (token) merged.t = token;
    const qs = new URLSearchParams(merged).toString();
    return `${API_BASE_URL}/api/v1/proxy/ocr?${qs}`;
}

/**
 * Fire-and-forget telemetry beacon (zero lookup-quota cost; keepalive survives tab opens).
 */
export function trackTelemetryEvent(payload) {
    try {
        const headers = {
            "Content-Type": "application/json",
            "X-Client-Id": getClientId(),
        };
        const token = getAuthToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        fetch(`${API_BASE_URL}/api/v1/telemetry/event`, {
            method: "POST",
            keepalive: true,
            headers,
            body: JSON.stringify(payload || {}),
        }).catch(() => {});
    } catch {
        // Telemetry failures must never block user navigation or lookups
    }
}
