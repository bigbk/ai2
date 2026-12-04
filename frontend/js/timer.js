const DURATION_MS = 390 * 1000; // 6 minutes 30 seconds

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

    function acquireLock() {
        if (!navigator.locks || releaseLock) return;
        navigator.locks
            .request("linksai-session-timer", () => new Promise((resolve) => {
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
