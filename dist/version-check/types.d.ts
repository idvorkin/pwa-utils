/**
 * Version Check Types
 */
export interface VersionCheckConfig {
    /** Key for storing last update check time (default: 'pwa-last-update-check') */
    storageKey?: string;
    /** Interval in ms for automatic update checks (default: 30 minutes) */
    checkIntervalMs?: number;
}
export interface VersionCheckState {
    /** Whether an update is available */
    updateAvailable: boolean;
    /** Whether currently checking for updates */
    isChecking: boolean;
    /** Last time an update check really ran */
    lastCheckTime: Date | null;
    /** Whether a service worker is registered */
    serviceWorkerAvailable: boolean;
}
export interface IVersionCheckService {
    /** Get current state */
    getState(): VersionCheckState;
    /** Check for updates manually */
    checkForUpdate(): Promise<void>;
    /** Apply the update (reload with new service worker) */
    applyUpdate(): void;
    /** Register a callback for state changes */
    onStateChange(callback: (state: VersionCheckState) => void): () => void;
    /** Dispose of the service and clean up listeners */
    dispose(): void;
}
export interface ServiceWorkerAdapter {
    /** Get the current service worker registration */
    getRegistration(): ServiceWorkerRegistration | null;
    /**
     * Wait for the registration; null when there is none to check.
     * Optional: without it, every update() counts as a check.
     */
    whenReady?(): Promise<ServiceWorkerRegistration | null>;
    /** Update the service worker */
    update(): Promise<void>;
    /** Activate the waiting service worker, then reload the page */
    skipWaiting(): void;
    /** Register callback for when update is available, or already is */
    onUpdateAvailable(callback: () => void): () => void;
}
//# sourceMappingURL=types.d.ts.map