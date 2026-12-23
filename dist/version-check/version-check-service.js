/**
 * Version Check Service
 *
 * Framework-agnostic service for checking PWA updates via service worker.
 * Can be used directly or wrapped by framework-specific hooks.
 */
import { DeviceService } from "../device-service";
const DEFAULT_STORAGE_KEY = "pwa-last-update-check";
const DEFAULT_CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
// `serviceWorker.ready` never settles on a page without a worker, so stop waiting.
const READY_TIMEOUT_MS = 10000;
// Reload anyway if the new worker has not taken control of the page by then.
const TAKEOVER_TIMEOUT_MS = 3000;
/**
 * Default service worker adapter that uses the browser's ServiceWorker API
 */
export function createBrowserServiceWorkerAdapter() {
    let registration = null;
    let updateCallback = null;
    let ready = null;
    let reloadPending = false;
    // Without a controller this is a first install, not an update.
    const isUpdateWaiting = () => Boolean(registration?.waiting && navigator.serviceWorker.controller);
    const onWorkerStateChange = (event) => {
        const worker = event.target;
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
            // New service worker is installed and waiting
            updateCallback?.();
        }
    };
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        ready = navigator.serviceWorker.ready.then((reg) => {
            registration = reg;
            const trackInstalling = () => reg.installing?.addEventListener("statechange", onWorkerStateChange);
            reg.addEventListener("updatefound", trackInstalling);
            // `updatefound` does not fire again for a worker found before now
            trackInstalling();
            if (isUpdateWaiting()) {
                updateCallback?.();
            }
            return reg;
        });
    }
    async function whenReady() {
        if (registration || !ready)
            return registration;
        let timer;
        const timeout = new Promise((resolve) => {
            timer = setTimeout(() => resolve(null), READY_TIMEOUT_MS);
        });
        try {
            return await Promise.race([ready, timeout]);
        }
        finally {
            clearTimeout(timer);
        }
    }
    return {
        getRegistration() {
            return registration;
        },
        whenReady,
        async update() {
            const reg = await whenReady();
            await reg?.update();
        },
        skipWaiting() {
            if (reloadPending)
                return;
            const waiting = registration?.waiting;
            if (!waiting) {
                window.location.reload();
                return;
            }
            // Reloading before the new worker is in control can load the old version
            const container = navigator.serviceWorker;
            const reload = () => {
                clearTimeout(timer);
                container.removeEventListener("controllerchange", reload);
                reloadPending = false;
                window.location.reload();
            };
            reloadPending = true;
            const timer = setTimeout(reload, TAKEOVER_TIMEOUT_MS);
            container.addEventListener("controllerchange", reload);
            waiting.postMessage({ type: "SKIP_WAITING" });
        },
        onUpdateAvailable(callback) {
            updateCallback = callback;
            if (isUpdateWaiting()) {
                callback();
            }
            return () => {
                updateCallback = null;
            };
        },
    };
}
/**
 * Create a mock service worker adapter for testing
 */
export function createMockServiceWorkerAdapter(overrides = {}) {
    let updateCallback = null;
    let hasUpdate = false;
    const adapter = {
        getRegistration: () => null,
        update: async () => {
            // Simulate update check
        },
        skipWaiting: () => {
            // Simulate skip waiting
        },
        onUpdateAvailable(callback) {
            updateCallback = callback;
            // Trigger callback if update was already set
            if (hasUpdate) {
                callback();
            }
            return () => {
                updateCallback = null;
            };
        },
        ...overrides,
    };
    // Add helper to simulate update for testing
    adapter.simulateUpdate = () => {
        hasUpdate = true;
        updateCallback?.();
    };
    return adapter;
}
export class VersionCheckService {
    constructor(config = {}, deviceService = DeviceService, swAdapter) {
        this.listeners = new Set();
        this.checkInterval = null;
        this.unsubscribeUpdate = null;
        this.config = {
            storageKey: config.storageKey ?? DEFAULT_STORAGE_KEY,
            checkIntervalMs: config.checkIntervalMs ?? DEFAULT_CHECK_INTERVAL_MS,
        };
        this.deviceService = deviceService;
        this.swAdapter = swAdapter ?? createBrowserServiceWorkerAdapter();
        // Initialize state from storage
        const storedTime = this.deviceService.getStorageItem(this.config.storageKey);
        this.state = {
            updateAvailable: false,
            isChecking: false,
            lastCheckTime: storedTime ? new Date(storedTime) : null,
            serviceWorkerAvailable: false,
        };
        // Subscribe to update notifications
        this.unsubscribeUpdate = this.swAdapter.onUpdateAvailable(() => {
            this.updateState({ updateAvailable: true });
        });
        // Start periodic update checks
        this.startPeriodicChecks();
    }
    getState() {
        return { ...this.state };
    }
    async checkForUpdate() {
        if (this.state.isChecking)
            return;
        this.updateState({ isChecking: true });
        try {
            if (this.swAdapter.whenReady && !(await this.swAdapter.whenReady())) {
                // Nothing to check, so leave the last check time alone
                this.updateState({ serviceWorkerAvailable: false });
                return;
            }
            await this.swAdapter.update();
            const now = new Date();
            this.deviceService.setStorageItem(this.config.storageKey, now.toISOString());
            this.updateState({
                lastCheckTime: now,
                serviceWorkerAvailable: this.swAdapter.getRegistration() !== null,
            });
        }
        catch (error) {
            console.error("Failed to check for updates:", error);
        }
        finally {
            this.updateState({ isChecking: false });
        }
    }
    applyUpdate() {
        this.swAdapter.skipWaiting();
    }
    onStateChange(callback) {
        this.listeners.add(callback);
        return () => {
            this.listeners.delete(callback);
        };
    }
    dispose() {
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
            this.checkInterval = null;
        }
        if (this.unsubscribeUpdate) {
            this.unsubscribeUpdate();
            this.unsubscribeUpdate = null;
        }
        this.listeners.clear();
    }
    updateState(partial) {
        this.state = { ...this.state, ...partial };
        for (const listener of this.listeners) {
            listener(this.getState());
        }
    }
    startPeriodicChecks() {
        if (this.config.checkIntervalMs > 0) {
            this.checkInterval = setInterval(() => {
                this.checkForUpdate();
            }, this.config.checkIntervalMs);
        }
    }
}
//# sourceMappingURL=version-check-service.js.map