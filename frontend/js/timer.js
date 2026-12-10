const DURATION_MS = 390 * 1000; // 6 minutes 30 seconds
export const SHARED_TIMER_STORAGE_KEY = "linksai_shared_timer_v1";
export const SHARED_TIMER_CHIME_KEY = "linksai_shared_timer_chime_v1";
export const SHARED_TIMER_CHANNEL = "linksai-shared-timer";
const MAX_SHARED_TIMER_AGE_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_OVERTIME_MS = 2 * 60 * 60 * 1000; // 2 hours

export function createTimerTabId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function claimTimerChime(endTime) {
    if (!Number.isFinite(Number(endTime))) return false;
    const token = String(Math.round(Number(endTime)));
    try {
        if (localStorage.getItem(SHARED_TIMER_CHIME_KEY) === token) {
            return false;
        }
        localStorage.setItem(SHARED_TIMER_CHIME_KEY, token);
        return true;
    } catch {
        return true;
    }
}

export function formatTimerValues(ms, running = true) {
    const expired = running ? ms <= 0 : ms < 0;
    const totalSecs = ms > 0 ? Math.ceil(ms / 1000) : Math.floor(Math.abs(ms) / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const tabStr = `${mins}:${secs < 10 ? "0" : ""}${secs}`;
    const hudStr = `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
    return { expired, tabStr, hudStr };
}

export function readSharedTimerState() {
    try {
        const raw = localStorage.getItem(SHARED_TIMER_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return null;
        const now = Date.now();
        const updatedAt = Number(parsed.updatedAt) || 0;
        if (updatedAt && now - updatedAt > MAX_SHARED_TIMER_AGE_MS) return null;
        const running = Boolean(parsed.running);
        const endTime = running && Number.isFinite(Number(parsed.endTime)) ? Number(parsed.endTime) : null;
        if (running && (endTime === null || now - endTime > MAX_OVERTIME_MS)) return null;
        const remainingMs = Number.isFinite(Number(parsed.remainingMs)) ? Number(parsed.remainingMs) : DURATION_MS;
        const ownerTabId = typeof parsed.ownerTabId === "string" ? parsed.ownerTabId : "";
        const senderTabId = typeof parsed.senderTabId === "string" ? parsed.senderTabId : "";
        return { running, endTime, remainingMs, updatedAt, ownerTabId, senderTabId };
    } catch {
        return null;
    }
}

export function publishSharedTimerState({ running, endTime, remainingMs, ownerTabId = "", senderTabId = "" }) {
    const payload = {
        running: Boolean(running),
        endTime: running && Number.isFinite(Number(endTime)) ? Number(endTime) : null,
        remainingMs: Number.isFinite(Number(remainingMs)) ? Number(remainingMs) : DURATION_MS,
        updatedAt: Date.now(),
        ownerTabId: typeof ownerTabId === "string" ? ownerTabId : "",
        senderTabId: typeof senderTabId === "string" ? senderTabId : "",
    };
    try {
        localStorage.setItem(SHARED_TIMER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Ignore storage restrictions
    }
    try {
        if (typeof BroadcastChannel === "function") {
            const ch = new BroadcastChannel(SHARED_TIMER_CHANNEL);
            ch.postMessage(payload);
            ch.close();
        }
    } catch {
        // Ignore BroadcastChannel errors
    }
    return payload;
}

/**
 * Subscribe to cross-tab timer updates via localStorage + BroadcastChannel.
 * Returns an unsubscribe function.
 */
export function subscribeSharedTimerState(onUpdate) {
    let channel = null;

    const handleStorage = (event) => {
        if (event.key !== SHARED_TIMER_STORAGE_KEY) return;
        onUpdate?.(readSharedTimerState());
    };
    window.addEventListener("storage", handleStorage);

    try {
        if (typeof BroadcastChannel === "function") {
            channel = new BroadcastChannel(SHARED_TIMER_CHANNEL);
            channel.onmessage = (event) => {
                const data = event?.data;
                if (data && typeof data === "object") {
                    const running = Boolean(data.running);
                    const endTime = running && Number.isFinite(Number(data.endTime)) ? Number(data.endTime) : null;
                    const remainingMs = Number.isFinite(Number(data.remainingMs)) ? Number(data.remainingMs) : DURATION_MS;
                    onUpdate?.({
                        running,
                        endTime,
                        remainingMs,
                        updatedAt: Number(data.updatedAt) || Date.now(),
                        ownerTabId: typeof data.ownerTabId === "string" ? data.ownerTabId : "",
                        senderTabId: typeof data.senderTabId === "string" ? data.senderTabId : "",
                    });
                } else {
                    onUpdate?.(readSharedTimerState());
                }
            };
        }
    } catch {
        channel = null;
    }

    return () => {
        window.removeEventListener("storage", handleStorage);
        if (channel) {
            try {
                channel.close();
            } catch {
                // Ignore
            }
            channel = null;
        }
    };
}

/**
 * Mirror the main tab's live 6:30 countdown onto a secondary tab (e.g. PDF Viewer)
 * via localStorage + BroadcastChannel without playing duplicate audio chimes.
 */
export function attachSharedTabTimer({ getBaseTitle, onRender } = {}) {
    let state = null;
    let lastRenderKey = "";
    let channel = null;

    function resolveBaseTitle() {
        const t = typeof getBaseTitle === "function" ? getBaseTitle() : "";
        return String(t || "LINKS_AI");
    }

    function render(force = false) {
        const baseTitle = resolveBaseTitle();
        if (!state || !state.running || state.endTime === null) {
            const key = `idle:${baseTitle}`;
            if (!force && key === lastRenderKey) return;
            lastRenderKey = key;
            document.title = baseTitle;
            onRender?.({ running: false, expired: false, tabStr: "", hudStr: "" });
            return;
        }
        const ms = state.endTime - Date.now();
        const { expired, tabStr, hudStr } = formatTimerValues(ms, true);
        const key = `run:${expired ? "1" : "0"}:${tabStr}:${baseTitle}`;
        if (!force && key === lastRenderKey) return;
        lastRenderKey = key;

        document.title = expired ? `🔔 (+${tabStr}) ${baseTitle}` : `(${tabStr}) ${baseTitle}`;
        onRender?.({ running: true, expired, tabStr, hudStr });
    }

    const ticker = createBackgroundTicker(() => render(false), 250);

    function applyState(nextState) {
        state = nextState && nextState.running && nextState.endTime !== null ? nextState : null;
        lastRenderKey = "";
        if (state) {
            ticker.start();
        } else {
            ticker.stop();
        }
        render(true);
    }

    const handleStorage = (event) => {
        if (event.key !== SHARED_TIMER_STORAGE_KEY) return;
        applyState(readSharedTimerState());
    };
    window.addEventListener("storage", handleStorage);

    try {
        if (typeof BroadcastChannel === "function") {
            channel = new BroadcastChannel(SHARED_TIMER_CHANNEL);
            channel.onmessage = (event) => {
                const data = event?.data;
                if (data && typeof data === "object") {
                    applyState(data);
                } else {
                    applyState(readSharedTimerState());
                }
            };
        }
    } catch {
        channel = null;
    }

    applyState(readSharedTimerState());

    return {
        refreshTitle() {
            render(true);
        },
        destroy() {
            ticker.stop();
            window.removeEventListener("storage", handleStorage);
            if (channel) {
                try {
                    channel.close();
                } catch {
                    // Ignore
                }
                channel = null;
            }
        },
    };
}

/**
 * Create a timer ticker backed by an inline Web Worker (plus Web Lock + visibility resync)
 * so Chromium/Edge do not throttle or sleep the countdown when the tab loses focus.
 */
export function createBackgroundTicker(onTick, intervalMs = 250) {
    let worker = null;
    let workerUrl = null;
    let fallbackId = null;
    let releaseLock = null;
    let active = false;

    const handleVisibility = () => {
        if (active) onTick();
    };

    const lockName = `linksai-session-timer-${Math.random().toString(36).slice(2, 10)}`;

    function acquireLock() {
        if (!navigator.locks || releaseLock) return;
        navigator.locks
            .request(lockName, () => new Promise((resolve) => {
                releaseLock = resolve;
            }))
            .catch(() => {});
    }

    function releaseTimerLock() {
        if (releaseLock) {
            releaseLock();
            releaseLock = null;
        }
    }

    function start() {
        stop();
        active = true;
        acquireLock();
        document.addEventListener("visibilitychange", handleVisibility);
        window.addEventListener("focus", handleVisibility);

        try {
            const code = `const id = setInterval(() => postMessage(0), ${Math.max(100, intervalMs)}); self.onclose = () => clearInterval(id);`;
            const blob = new Blob([code], { type: "application/javascript" });
            workerUrl = URL.createObjectURL(blob);
            worker = new Worker(workerUrl);
            worker.onmessage = () => {
                if (active) onTick();
            };
            worker.onerror = () => {
                if (worker) {
                    worker.terminate();
                    worker = null;
                }
                if (active && !fallbackId) {
                    fallbackId = setInterval(onTick, intervalMs);
                }
            };
        } catch {
            fallbackId = setInterval(onTick, intervalMs);
        }
    }

    function stop() {
        active = false;
        document.removeEventListener("visibilitychange", handleVisibility);
        window.removeEventListener("focus", handleVisibility);
        if (worker) {
            worker.terminate();
            worker = null;
        }
        if (workerUrl) {
            URL.revokeObjectURL(workerUrl);
            workerUrl = null;
        }
        if (fallbackId) {
            clearInterval(fallbackId);
            fallbackId = null;
        }
        releaseTimerLock();
    }

    return { start, stop };
}

/**
 * Mild two-note Web Audio chime unlocked on user interaction so it plays when the timer expires.
 */
export function createTimerChime() {
    let audioCtx = null;

    function getContext() {
        if (audioCtx) return audioCtx;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
        return audioCtx;
    }

    function unlock() {
        try {
            const ctx = getContext();
            if (ctx && ctx.state === "suspended") {
                ctx.resume().catch(() => {});
            }
        } catch {
            // AudioContext unavailable in restricted environments
        }
    }

    async function play() {
        try {
            const ctx = getContext();
            if (!ctx) return false;
            if (ctx.state === "suspended") {
                await ctx.resume();
            }
            const now = ctx.currentTime + 0.02;
            const notes = [
                { freq: 523.25, delay: 0.0, duration: 0.42, gain: 0.09 },  // C5 soft bell
                { freq: 783.99, delay: 0.16, duration: 0.62, gain: 0.1 },  // G5 gentle chime
            ];
            for (const note of notes) {
                const osc = ctx.createOscillator();
                const amp = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(note.freq, now + note.delay);

                amp.gain.setValueAtTime(0.0001, now + note.delay);
                amp.gain.linearRampToValueAtTime(note.gain, now + note.delay + 0.02);
                amp.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);

                osc.connect(amp);
                amp.connect(ctx.destination);
                osc.start(now + note.delay);
                osc.stop(now + note.delay + note.duration + 0.03);
            }
            return true;
        } catch {
            return false;
        }
    }

    return { unlock, play };
}

export function initTimer(displayEl, originalTitle) {
    let running = false;
    let endTime = null;
    let timerExpired = false;
    let lastRenderKey = "";
    const chime = createTimerChime();

    function updateDisplay(timeRemaining) {
        const isExpired = timeRemaining <= 0;
        const absSeconds = timeRemaining > 0
            ? Math.ceil(timeRemaining / 1000)
            : Math.floor(Math.abs(timeRemaining) / 1000);
        const minutes = Math.floor(absSeconds / 60);
        const seconds = absSeconds % 60;
        const timerText = `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
        const displayText = isExpired ? `+${timerText}` : timerText;
        const key = `${isExpired ? "1" : "0"}:${displayText}`;
        if (key === lastRenderKey) return;
        lastRenderKey = key;

        displayEl.textContent = displayText;
        document.title = isExpired ? `🔔 (${displayText}) ${originalTitle}` : `(${displayText}) ${originalTitle}`;
    }

    const ticker = createBackgroundTicker(() => {
        if (!running || endTime === null) return;
        const timeLeft = endTime - Date.now();
        updateDisplay(timeLeft);
        if (timeLeft <= 0 && !timerExpired) {
            timerExpired = true;
            chime.play();
        }
    }, 250);

    function start() {
        chime.unlock();
        running = true;
        timerExpired = false;
        lastRenderKey = "";
        endTime = Date.now() + DURATION_MS;

        displayEl.style.display = "block";
        updateDisplay(DURATION_MS);
        ticker.start();
    }

    document.body.addEventListener("click", (event) => {
        if (event.target === document.body) {
            start();
        }
    });
}
