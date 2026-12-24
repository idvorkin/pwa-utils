/**
 * BugReporterProvider with the real services: they must outlive re-renders.
 */

import { act, renderHook } from "@testing-library/react";
import { type ReactNode, StrictMode, createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionRecorder } from "../session-recorder/index.js";
import type { BugReporterProviderProps } from "./types.js";
import { BugReporterProvider, useBugReporter } from "./useBugReporter.js";

function renderProvider(getProps: () => Partial<BugReporterProviderProps>) {
	return renderHook(() => useBugReporter(), {
		wrapper: ({ children }: { children: ReactNode }) =>
			createElement(BugReporterProvider, {
				repository: "owner/repo",
				...getProps(),
				children,
			}),
	});
}

describe("BugReporterProvider services", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each([
		["default labels", () => ({})],
		["an inline labels array", () => ({ labels: ["bug", "user-reported"] })],
	])("keeps one recording session across re-renders with %s", (_, getProps) => {
		const start = vi.spyOn(SessionRecorder.prototype, "start");
		const dispose = vi.spyOn(SessionRecorder.prototype, "dispose");
		vi.spyOn(console, "error").mockImplementation(() => {});

		const { result, rerender, unmount } = renderProvider(getProps);
		rerender();
		rerender();

		expect(start).toHaveBeenCalledTimes(1);
		expect(dispose).not.toHaveBeenCalled();

		// The recorder still sees errors after the re-renders
		const before = result.current.getMetadata().errors;
		console.error("boom");
		expect(result.current.getMetadata().errors).toBe(before + 1);

		unmount();
		expect(dispose).toHaveBeenCalledTimes(1);
	});

	it("is still recording after the StrictMode remount", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { result, unmount } = renderHook(() => useBugReporter(), {
			wrapper: ({ children }: { children: ReactNode }) =>
				createElement(
					StrictMode,
					null,
					createElement(BugReporterProvider, {
						repository: "owner/repo",
						children,
					}),
				),
		});

		const before = result.current.getMetadata().errors;
		console.error("boom");

		expect(result.current.getMetadata().errors).toBe(before + 1);
		unmount();
	});

	it("uses the current repository and labels after they change", async () => {
		const open = vi.spyOn(window, "open").mockReturnValue(null);
		let props = { repository: "owner/one", labels: ["bug"] };
		const { result, rerender, unmount } = renderProvider(() => props);

		props = { repository: "owner/two", labels: ["feedback"] };
		rerender();
		await act(() => result.current.submitBugReport("Title"));

		const url = new URL(String(open.mock.calls[0][0]));
		expect(url.pathname).toBe("/owner/two/issues/new");
		expect(url.searchParams.get("labels")).toBe("feedback");
		unmount();
	});
});
