import { createFetchClient } from "@zayne-labs/callapi";
import { afterEach, beforeEach, expect, expectTypeOf, test, vi } from "vitest";
import { uploadProgressPlugin, type UploadProgressEvent } from "./upload-progress";

let status = 200;
let mode: "error" | "hang" | "load" = "load";
let sent: FakeXHR[] = [];

class FakeXHR extends EventTarget {
	headers: Record<string, string> = {};
	method = "";
	response: Blob | null = null;
	responseType = "";
	status = 0;
	statusText = "";
	upload = new EventTarget();
	url = "";
	withCredentials = false;
	abort() {
		this.dispatchEvent(new Event("abort"));
		this.dispatchEvent(new Event("loadend"));
	}
	getAllResponseHeaders() {
		return `content-type: application/json\r\nx-url: ${this.url}\r\n`;
	}
	open(method: string, url: string) {
		this.method = method;
		this.url = url;
	}
	send() {
		sent.push(this);
		if (mode === "hang") return;
		setTimeout(() => {
			for (const loaded of [50, 100])
				this.upload.dispatchEvent(
					Object.assign(new Event("progress"), { lengthComputable: true, loaded, total: 100 })
				);
			this.status = status;
			this.response = new Blob([status === 204 ? "" : JSON.stringify({ via: "xhr" })]);
			this.dispatchEvent(new Event(mode));
			this.dispatchEvent(new Event("loadend"));
		}, 0);
	}
	setRequestHeader(name: string, value: string) {
		this.headers[name] = value;
	}
}

const fetchMock = vi.fn(() => Promise.resolve(Response.json({ via: "fetch" })));
beforeEach(() => {
	status = 200;
	mode = "load";
	sent = [];
	fetchMock.mockClear();
	vi.stubGlobal("XMLHttpRequest", FakeXHR);
	vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const baseURL = "https://api.example.com";
const post = { body: { a: 1 }, method: "POST" } as const;

test("Upload Progress Plugin - request callback replaces the base callback", async () => {
	const onBaseProgress = vi.fn<(event: UploadProgressEvent) => void>();
	const onRequestProgress = vi.fn<(event: UploadProgressEvent) => void>();

	const client = createFetchClient({
		baseURL,
		onUploadProgress: onBaseProgress,
		plugins: [uploadProgressPlugin()],
	});

	const { data } = await client("/a", post);

	expect(data).toEqual({ via: "xhr" });
	expect(onBaseProgress.mock.calls.map(([event]) => event.progress)).toEqual([50, 100]);

	onBaseProgress.mockClear();
	await client("/a", { ...post, onUploadProgress: onRequestProgress });

	expect(onBaseProgress).not.toHaveBeenCalled();
	expect(onRequestProgress).toHaveBeenCalledTimes(2);
	expect(sent[0]).toMatchObject({
		headers: { "content-type": "application/json" },
		method: "POST",
		url: `${baseURL}/a`,
	});
	expect(fetchMock).not.toHaveBeenCalled();
});

test("Upload Progress Plugin - falls back to fetch when XHR can't be used", async () => {
	const onUploadProgress = vi.fn();
	const client = createFetchClient({ baseURL, plugins: [uploadProgressPlugin()] });
	await client("/a", post);
	await client("/b", { onUploadProgress });
	await client("/c", { ...post, onRequestStream: () => {}, onUploadProgress });
	vi.stubGlobal("XMLHttpRequest", undefined);
	await client("/d", { ...post, onUploadProgress });
	expect(fetchMock).toHaveBeenCalledTimes(4);
	expect(sent).toHaveLength(0);
});

const createUploadClient = () => {
	return createFetchClient({ baseURL, onUploadProgress: () => {}, plugins: [uploadProgressPlugin()] });
};

test("Upload Progress Plugin - handles error and empty responses", async () => {
	const client = createUploadClient();

	status = 422;
	const failed = await client("/a", post);
	expect(failed.error?.name).toBe("HTTPError");

	status = 204;
	const empty = await client("/a", post);
	expect(empty.error).toBeNull();
	expect(empty.data).toBeNull();
	expect(empty.response?.status).toBe(204);

	mode = "error";
	const offline = await client("/a", post);
	expect(offline.error?.name).toBe("TypeError");
});

test("Upload Progress Plugin - reports timeouts and aborts like fetch", async () => {
	const client = createUploadClient();
	mode = "hang";

	const timedOut = await client("/a", { ...post, timeout: 20 });
	expect(timedOut.error?.name).toBe("TimeoutError");

	const controller = new AbortController();
	const request = client("/a", { ...post, signal: controller.signal });
	await vi.waitFor(() => expect(sent).toHaveLength(2));
	controller.abort();

	const aborted = await request;
	expect(aborted.error?.name).toBe("AbortError");
});

test("Upload Progress Plugin - types onUploadProgress only when installed", async () => {
	const client = createFetchClient({ baseURL, plugins: [uploadProgressPlugin()] });
	const plainClient = createFetchClient({ baseURL });

	await client("/a", {
		onUploadProgress: (event) => {
			expectTypeOf(event).toEqualTypeOf<UploadProgressEvent>();
		},
	});

	// @ts-expect-error -- The option needs the plugin
	await plainClient("/a", { onUploadProgress: () => {} });

	expect(fetchMock).toHaveBeenCalledTimes(2);
});
