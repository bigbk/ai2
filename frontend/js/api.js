import { API_BASE_URL } from "./config.js";

const AUTH_TOKEN_KEY = "linksai_auth_token";
const PRICING_PIN_TOKEN_KEY = "linksai_pricing_pin_token";
const CLIENT_ID_KEY = "linksai_client_id";

let memoryClientId = "";
let memoryAuthToken = "";
let memoryPricingPinToken = "";
let lastPricingPinVerifiedAtMs = 0;

function getStorage() {
    try {
        return globalThis.localStorage || null;
    } catch {
        return null;
    }
}

function getSessionStorage() {
    try {
        return globalThis.sessionStorage || null;
    } catch {
        return null;
    }
}

export function buildQueryParams(params = {}) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params || {})) {
        if (value === undefined || value === null || value === "") continue;
        search.set(key, String(value));
    }
    return search.toString();
}

export function formatApiErrorDetail(payload, status) {
    if (payload && typeof payload === "object") {
        const detail = payload.detail;
        if (typeof detail === "string" && detail.trim()) {
            return detail.trim();
        }
        if (detail && typeof detail === "object" && !Array.isArray(detail) && typeof detail.message === "string" && detail.message.trim()) {
            return detail.message.trim();
        }
        if (Array.isArray(detail) && detail.length > 0) {
            const parts = detail
                .map((item) => {
                    if (typeof item === "string") return item.trim();
                    if (item && typeof item === "object") {
                        const loc = Array.isArray(item.loc) ? item.loc.filter((x) => x !== "query" && x !== "body").join(".") : "";
                        const msg = typeof item.msg === "string" ? item.msg.trim() : "";
                        if (loc && msg) return `${loc}: ${msg}`;
                        return msg;
                    }
                    return "";
                })
                .filter(Boolean);
            if (parts.length > 0) return parts.join("; ");
        }
    }
    if (typeof payload === "string" && payload.trim() && !payload.trim().startsWith("<")) {
        return payload.trim().slice(0, 240);
    }
    return `Request failed (HTTP ${status})`;
}

/**
 * Persist a per-browser client ID so backend rate limiting isolates individual coworkers
 * behind shared corporate VPN egress IPs without tracking cross-site identities.
 */
export function getClientId() {
    if (memoryClientId) return memoryClientId;
    try {
        const storage = getStorage();
        let cid = storage?.getItem(CLIENT_ID_KEY) || "";
        if (!/^[A-Za-z0-9_-]{12,48}$/.test(cid)) {
            const raw = (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
            cid = `web_${raw}`.slice(0, 40);
            storage?.setItem(CLIENT_ID_KEY, cid);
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
        const storage = getStorage();
        if (!storage) return memoryAuthToken;
        return storage.getItem(AUTH_TOKEN_KEY) || "";
    } catch {
        return memoryAuthToken;
    }
}

export function setAuthToken(token) {
    memoryAuthToken = token ? String(token) : "";
    try {
        const storage = getStorage();
        if (!storage) return;
        if (token) storage.setItem(AUTH_TOKEN_KEY, String(token));
        else storage.removeItem(AUTH_TOKEN_KEY);
    } catch {
        // Ignore private-mode storage restrictions
    }
}

export function clearAuthToken() {
    setAuthToken("");
}

/**
 * Per-browser-session Pricing PIN token (strictly sessionStorage — never localStorage)
 * so unlocking Retail Pricing or Wholesale Market Value persists for the active session
 * and resets automatically when the browser session closes.
 */
export function getPricingPinToken() {
    try {
        const storage = getSessionStorage();
        if (!storage) return memoryPricingPinToken;
        return storage.getItem(PRICING_PIN_TOKEN_KEY) || memoryPricingPinToken || "";
    } catch {
        return memoryPricingPinToken;
    }
}

export function setPricingPinToken(token, { markVerified = false } = {}) {
    const clean = token ? String(token) : "";
    memoryPricingPinToken = clean;
    lastPricingPinVerifiedAtMs = clean && markVerified ? Date.now() : (clean ? lastPricingPinVerifiedAtMs : 0);
    try {
        const storage = getSessionStorage();
        if (!storage) return;
        if (clean) storage.setItem(PRICING_PIN_TOKEN_KEY, clean);
        else storage.removeItem(PRICING_PIN_TOKEN_KEY);
    } catch {
        // Ignore private-mode storage restrictions
    }
}

export function clearPricingPinToken() {
    setPricingPinToken("");
}

export function isPricingPinRecentlyVerified(maxAgeMs = 60000) {
    return Boolean(getPricingPinToken()) && lastPricingPinVerifiedAtMs > 0 && (Date.now() - lastPricingPinVerifiedAtMs) < maxAgeMs;
}

/**
 * Fetch JSON from the backend API with browser client ID, auth token, timeout, and normalized errors.
 */
export async function fetchApiJson(path, timeoutMs = 75000, options = {}) {
    const controller = new AbortController();
    const externalSignal = options.signal || null;
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) {
            throw new DOMException("Aborted", "AbortError");
        }
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeoutMs);
    const headers = { ...(options.headers || {}) };
    headers["X-Client-Id"] = headers["X-Client-Id"] || getClientId();
    const token = getAuthToken();
    if (token && !headers.Authorization) {
        headers.Authorization = `Bearer ${token}`;
    }
    const pricingToken = getPricingPinToken();
    if (pricingToken && !headers["X-Pricing-Token"]) {
        headers["X-Pricing-Token"] = pricingToken;
    }

    try {
        const resp = await fetch(`${API_BASE_URL}${path}`, {
            method: options.method || "GET",
            headers,
            body: options.body,
            signal: controller.signal,
        });
        const contentType = resp.headers.get("content-type") || "";
        const rawText = await resp.text();
        let payload = rawText;
        if (contentType.includes("application/json")) {
            if (rawText.trim()) {
                try {
                    payload = JSON.parse(rawText);
                } catch {
                    payload = rawText;
                }
            } else {
                payload = null;
            }
        }

        if (!resp.ok) {
            const msg = formatApiErrorDetail(payload, resp.status);
            const errCode =
                payload &&
                typeof payload === "object" &&
                payload.detail &&
                typeof payload.detail === "object" &&
                !Array.isArray(payload.detail) &&
                typeof payload.detail.error_code === "string"
                    ? payload.detail.error_code
                    : "";
            if (errCode.startsWith("pricing_pin_")) {
                if (errCode === "pricing_pin_required" || errCode === "pricing_pin_not_configured") {
                    clearPricingPinToken();
                    if (
                        !options.skipPricingPinEvent &&
                        typeof globalThis.dispatchEvent === "function" &&
                        typeof CustomEvent === "function"
                    ) {
                        globalThis.dispatchEvent(
                            new CustomEvent("linksai:pricing-pin-required", {
                                detail: { message: msg, code: errCode },
                            }),
                        );
                    }
                }
            } else if (resp.status === 401 && !options.skipAuthClear) {
                clearAuthToken();
                if (typeof globalThis.dispatchEvent === "function" && typeof CustomEvent === "function") {
                    globalThis.dispatchEvent(new CustomEvent("linksai:auth-required", { detail: typeof payload?.detail === "string" ? payload.detail : "" }));
                }
            }
            const err = new Error(msg);
            err.status = resp.status;
            if (errCode) err.code = errCode;
            throw err;
        }
        return payload;
    } catch (err) {
        if (err?.name === "AbortError") {
            if (externalSignal?.aborted && !timedOut) throw err;
            throw new Error("The lookup timed out waiting for the upstream source. Please try again.");
        }
        throw err;
    } finally {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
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

export async function verifyPricingPin(pin) {
    const data = await fetchApiJson("/api/v1/auth/pricing-pin/verify", 15000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: String(pin ?? "").trim() }),
        skipAuthClear: true,
        skipPricingPinEvent: true,
    });
    if (data?.token) {
        setPricingPinToken(data.token, { markVerified: true });
    }
    return data;
}

export async function checkPricingPinStatus() {
    const data = await fetchApiJson("/api/v1/auth/pricing-pin/status", 8000, {
        skipAuthClear: true,
        skipPricingPinEvent: true,
    });
    if (data?.pin_configured && data?.unlocked) {
        lastPricingPinVerifiedAtMs = Date.now();
    } else {
        clearPricingPinToken();
    }
    return data;
}

export function getServiceUrl(service, vin, params = {}, { includeToken = false } = {}) {
    const merged = { ...params, cid: getClientId() };
    const token = includeToken ? getAuthToken() : "";
    if (token && !merged.t) merged.t = token;
    const qs = buildQueryParams(merged);
    const suffix = qs ? `?${qs}` : "";
    return `${API_BASE_URL}/api/v1/${encodeURIComponent(service)}/${encodeURIComponent(vin)}${suffix}`;
}

export function getActionUrl(actionId, params = {}, { includeToken = false } = {}) {
    const merged = { ...params, cid: getClientId() };
    const token = includeToken ? getAuthToken() : "";
    if (token && !merged.t) merged.t = token;
    const qs = buildQueryParams(merged);
    const suffix = qs ? `?${qs}` : "";
    return `${API_BASE_URL}/api/v1/actions/${encodeURIComponent(actionId)}${suffix}`;
}

/**
 * Resolve a non-PDF backend redirect action via authenticated JSON (`wrap=1`) and navigate a new tab
 * without placing session tokens (`?t=`) into browser history or outgoing Referer headers.
 */
export async function openActionRedirect(actionId, params = {}, { onError } = {}) {
    const popup = typeof window !== "undefined" && typeof window.open === "function"
        ? window.open("about:blank", "_blank")
        : null;
    if (popup) {
        try {
            popup.document.title = "Opening link...";
            popup.document.documentElement.style.background = "#0B1523";
        } catch {
            // Ignore cross-window restrictions
        }
    }
    const qs = buildQueryParams({ ...params, wrap: "1" });
    try {
        const data = await fetchApiJson(`/api/v1/actions/${encodeURIComponent(actionId)}?${qs}`, 20000);
        const targetUrl = typeof data?.url === "string" ? data.url.trim() : "";
        if (!/^https?:\/\//i.test(targetUrl)) {
            throw new Error("Invalid redirect destination returned by server.");
        }
        if (popup && !popup.closed) {
            try {
                popup.opener = null;
            } catch {
                // Ignore
            }
            popup.location.replace(targetUrl);
        } else if (typeof window !== "undefined" && typeof window.open === "function") {
            window.open(targetUrl, "_blank", "noopener,noreferrer");
        }
        return targetUrl;
    } catch (err) {
        if (popup && !popup.closed) {
            try {
                popup.close();
            } catch {
                // Ignore
            }
        }
        if (typeof onError === "function") {
            onError(err);
            return "";
        }
        throw err;
    }
}

export function getProxyPdfUrl(pdfUrl, ocr = false, vin = "", { includeToken = false } = {}) {
    const merged = { url: pdfUrl, ocr: ocr ? "1" : "0", cid: getClientId() };
    if (vin) merged.vin = String(vin).trim().toUpperCase();
    const token = includeToken ? getAuthToken() : "";
    if (token) merged.t = token;
    const qs = buildQueryParams(merged);
    return `${API_BASE_URL}/api/v1/proxy/pdf?${qs}`;
}

export function getProxyOcrUrl(filename = "document.pdf", vin = "", { includeToken = false } = {}) {
    const merged = { filename, cid: getClientId() };
    if (vin) merged.vin = String(vin).trim().toUpperCase();
    const token = includeToken ? getAuthToken() : "";
    if (token) merged.t = token;
    const qs = buildQueryParams(merged);
    return `${API_BASE_URL}/api/v1/proxy/ocr?${qs}`;
}

export function getVaultDocUrl(docId, { includeToken = false } = {}) {
    const merged = { cid: getClientId() };
    const token = includeToken ? getAuthToken() : "";
    if (token) merged.t = token;
    const qs = buildQueryParams(merged);
    return `${API_BASE_URL}/api/v1/vault/doc/${encodeURIComponent(docId)}${qs ? `?${qs}` : ""}`;
}

export function getVaultUploadUrl(
    vin,
    { filename = "window_sticker.pdf", source = "local_upload", ocrApplied = false, includeToken = false } = {}
) {
    const merged = {
        filename,
        source,
        ocr_applied: ocrApplied ? "1" : "0",
        cid: getClientId(),
    };
    const token = includeToken ? getAuthToken() : "";
    if (token) merged.t = token;
    const qs = buildQueryParams(merged);
    return `${API_BASE_URL}/api/v1/vault/vin/${encodeURIComponent(vin)}/pdf?${qs}`;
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
