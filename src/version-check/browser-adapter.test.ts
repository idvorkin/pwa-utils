import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockDeviceService } from "../device-service";
import {
	VersionCheckService,
	createBrowserServiceWorkerAdapter,
} from "./version-check-service";

class FakeWorker extends EventTarget {
	postMessage = vi.fn();
	constructor(public state: string) {
		super();
	}
	setState(state: string) {
		this.state = state;
		this.dispatchEvent(new Event("statechange"));
	}
}

class FakeRegistration extends EventTarget {
	installing: FakeWorker | null = null;
	waiting: FakeWorker | null = null;
	update = vi.fn(async () => {});
}

class FakeContainer extends EventTarget {
	controller: object | null = {};
	becomeReady!: (reg: FakeRegistration) => void;
	ready = new Promise<FakeRegistration>((resolve) => {
		this.becomeReady = resolve;
	});
}

const STORAGE_KEY = "pwa-last-update-check";

describe("createBrowserServiceWorkerAdapter", () => {
	let container: FakeContainer;
	let reg: FakeRegistration;
	const reload = vi.fn();

	beforeEach(() => {
		vi.useFakeTimers();
		reload.mockClear();
		container = new FakeContainer();
		reg = new FakeRegistration();
		vi.stubGlobal("navigator", { serviceWorker: container });
		vi.stubGlobal("window", { location: { reload } });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	async function ready() {
		container.becomeReady(reg);
		await vi.advanceTimersByTimeAsync(0);
	}

	describe("update detection", () => {
		it("reports a worker that was already waiting at page load", async () => {
			reg.waiting = new FakeWorker("installed");
			const onUpdate = vi.fn();
			createBrowserServiceWorkerAdapter().onUpdateAvailable(onUpdate);

			await ready();

			expect(onUpdate).toHaveBeenCalledTimes(1);
		});

		it("reports a waiting worker to a callback registered later", async () => {
			reg.waiting = new FakeWorker("installed");
			const adapter = createBrowserServiceWorkerAdapter();
			await ready();

			const onUpdate = vi.fn();
			adapter.onUpdateAvailable(onUpdate);

			expect(onUpdate).toHaveBeenCalledTimes(1);
		});

		it("reports a worker that was already installing at page load", async () => {
			const worker = new FakeWorker("installing");
			reg.installing = worker;
			const onUpdate = vi.fn();
			createBrowserServiceWorkerAdapter().onUpdateAvailable(onUpdate);
			await ready();
			expect(onUpdate).not.toHaveBeenCalled();

			worker.setState("installed");

			expect(onUpdate).toHaveBeenCalledTimes(1);
		});

		it("reports a worker found after page load", async () => {
			const onUpdate = vi.fn();
			createBrowserServiceWorkerAdapter().onUpdateAvailable(onUpdate);
			await ready();

			const worker = new FakeWorker("installing");
			reg.installing = worker;
			reg.dispatchEvent(new Event("updatefound"));
			worker.setState("installed");

			expect(onUpdate).toHaveBeenCalledTimes(1);
		});

		it("does not report a first install, which has no controller", async () => {
			container.controller = null;
			reg.waiting = new FakeWorker("installed");
			const onUpdate = vi.fn();
			createBrowserServiceWorkerAdapter().onUpdateAvailable(onUpdate);

			await ready();

			expect(onUpdate).not.toHaveBeenCalled();
		});
	});

	describe("skipWaiting", () => {
		it("reloads once, after the new worker takes control", async () => {
			const worker = new FakeWorker("installed");
			reg.waiting = worker;
			const adapter = createBrowserServiceWorkerAdapter();
			await ready();

			adapter.skipWaiting();
			expect(worker.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
			expect(reload).not.toHaveBeenCalled();

			container.dispatchEvent(new Event("controllerchange"));
			container.dispatchEvent(new Event("controllerchange"));
			await vi.advanceTimersByTimeAsync(60_000);

			expect(reload).toHaveBeenCalledTimes(1);
		});

		it("still reloads when the new worker never takes control", async () => {
			reg.waiting = new FakeWorker("installed");
			const adapter = createBrowserServiceWorkerAdapter();
			await ready();

			adapter.skipWaiting();
			adapter.skipWaiting();
			expect(reload).not.toHaveBeenCalled();
			await vi.advanceTimersByTimeAsync(60_000);

			expect(reload).toHaveBeenCalledTimes(1);
		});

		it("reloads at once when nothing is waiting", async () => {
			const adapter = createBrowserServiceWorkerAdapter();
			await ready();

			adapter.skipWaiting();

			expect(reload).toHaveBeenCalledTimes(1);
		});
	});

	describe("VersionCheckService on top of it", () => {
		it("runs the first check once the registration is ready", async () => {
			const device = createMockDeviceService();
			const service = new VersionCheckService({ checkIntervalMs: 0 }, device);

			const check = service.checkForUpdate();
			await vi.advanceTimersByTimeAsync(100);
			expect(device.getStorageItem(STORAGE_KEY)).toBeNull();

			await ready();
			await check;

			expect(reg.update).toHaveBeenCalledTimes(1);
			expect(service.getState().lastCheckTime).toBeInstanceOf(Date);
			expect(service.getState().serviceWorkerAvailable).toBe(true);
			expect(device.getStorageItem(STORAGE_KEY)).not.toBeNull();
			service.dispose();
		});

		it("does not claim a check when no worker is ever registered", async () => {
			const device = createMockDeviceService();
			const service = new VersionCheckService({ checkIntervalMs: 0 }, device);

			const check = service.checkForUpdate();
			await vi.advanceTimersByTimeAsync(60_000);
			await check;

			expect(service.getState().isChecking).toBe(false);
			expect(service.getState().lastCheckTime).toBeNull();
			expect(device.getStorageItem(STORAGE_KEY)).toBeNull();
			service.dispose();
		});

		it("does not claim a check in a browser without service workers", async () => {
			vi.stubGlobal("navigator", {});
			const device = createMockDeviceService();
			const service = new VersionCheckService({ checkIntervalMs: 0 }, device);

			await service.checkForUpdate();

			expect(service.getState().lastCheckTime).toBeNull();
			expect(device.getStorageItem(STORAGE_KEY)).toBeNull();
			service.dispose();
		});
	});
});
