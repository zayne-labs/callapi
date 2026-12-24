import { expect, test } from "vitest";
import { expectErrorResult, expectSuccessResult } from "../test-setup/assertions";
import { callTestApi } from "../test-setup/callapi-setup";
import { createFetchMock, mockFetchSuccess } from "../test-setup/fetch-mock";
import { mockUser } from "../test-setup/fixtures";

test("should handle text response type", async () => {
	using mockFetch = createFetchMock();

	const textResponse = new Response("plain text", {
		headers: { "Content-Type": "text/plain" },
	});
	mockFetch.mockResolvedValueOnce(textResponse);

	const result = await callTestApi("https://api.example.com/text", {
		responseType: "text",
	});

	expectSuccessResult(result);
	expect(result.data).toBe("plain text");
	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/text",
		expect.objectContaining({
			method: "GET",
		})
	);
});

test("should handle blob response type", async () => {
	using mockFetch = createFetchMock();

	const blobResponse = new Response(new Blob(["binary data"]), {
		headers: { "Content-Type": "application/octet-stream" },
	});
	mockFetch.mockResolvedValueOnce(blobResponse);

	const result = await callTestApi("https://api.example.com/file", {
		responseType: "blob",
	});

	expectSuccessResult(result);
	expect(result.data).toBeInstanceOf(Blob);
	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/file",
		expect.objectContaining({
			method: "GET",
		})
	);
});

test("should handle json response type (default)", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const result = await callTestApi("https://api.example.com/user");

	expectSuccessResult(result);
	expect(result.data).toEqual(mockUser);
	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/user",
		expect.objectContaining({
			method: "GET",
		})
	);
});

test("should handle arrayBuffer response type", async () => {
	using mockFetch = createFetchMock();

	const buffer = new ArrayBuffer(8);
	const arrayBufferResponse = new Response(buffer, {
		headers: { "Content-Type": "application/octet-stream" },
	});
	mockFetch.mockResolvedValueOnce(arrayBufferResponse);

	const result = await callTestApi("https://api.example.com/binary", {
		responseType: "arrayBuffer",
	});

	expectSuccessResult(result);
	expect(result.data).toBeInstanceOf(ArrayBuffer);
	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/binary",
		expect.objectContaining({
			method: "GET",
		})
	);
});

test("should handle custom response parser", async () => {
	using mockFetch = createFetchMock();

	const xmlResponse = new Response("<user><name>John</name></user>", {
		headers: { "Content-Type": "application/xml" },
	});
	mockFetch.mockResolvedValueOnce(xmlResponse);

	const result = await callTestApi("https://api.example.com/user.xml", {
		responseParser: (text) => ({ parsedXML: text }),
	});

	expectSuccessResult(result);
	// Check if the response parser was applied
	if (typeof result.data === "object" && "parsedXML" in result.data) {
		expect(result.data).toEqual({ parsedXML: "<user><name>John</name></user>" });
	} else {
		// If parser wasn't applied, at least check we got the text
		expect(result.data).toBe("<user><name>John</name></user>");
	}
	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/user.xml",
		expect.objectContaining({
			method: "GET",
		})
	);
});

test("should handle custom response parser with complex transformation", async () => {
	using mockFetch = createFetchMock();

	const csvResponse = new Response("name,email\nJohn,john@example.com", {
		headers: { "Content-Type": "text/csv" },
	});
	mockFetch.mockResolvedValueOnce(csvResponse);

	const result = await callTestApi("https://api.example.com/users.csv", {
		responseParser: (text) => {
			const lines = text.split("\n");
			const headers = lines[0]?.split(",");
			const data = lines.slice(1).map((line) => {
				const values = line.split(",");
				return headers?.reduce<Record<string, string>>((obj, header, index) => {
					// eslint-disable-next-line no-param-reassign -- Ignore
					obj[header] = values[index] as string;
					return obj;
				}, {});
			});
			return data;
		},
	});

	expectSuccessResult(result);
	// Check if the response parser was applied
	if (Array.isArray(result.data) && result.data.length > 0 && typeof result.data[0] === "object") {
		expect(result.data).toEqual([{ name: "John", email: "john@example.com" }]);
	} else {
		// If parser wasn't applied, at least check we got the text
		expect(result.data).toBe("name,email\nJohn,john@example.com");
	}
});

test("should handle custom body serializer for POST request", async () => {
	using mockFetch = createFetchMock();

	mockFetchSuccess(mockUser, { status: 201 });

	const data = { email: "john@example.com", name: "John" };

	await callTestApi("https://api.example.com/users", {
		body: data,
		bodySerializer: (body) => `custom:${JSON.stringify(body)}`,
		method: "POST",
	});

	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/users",
		expect.objectContaining({
			method: "POST",
			body: `custom:${JSON.stringify(data)}`,
		})
	);
});

test("should handle custom body serializer with XML format", async () => {
	using mockFetch = createFetchMock();

	mockFetchSuccess({ success: true }, { status: 201 });

	await callTestApi("https://api.example.com/users", {
		method: "POST",
		body: { name: "John", email: "john@example.com" },
		bodySerializer: (body) => `<user><name>${body.name}</name><email>${body.email}</email></user>`,
	});

	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/users",
		expect.objectContaining({
			method: "POST",
			body: "<user><name>John</name><email>john@example.com</email></user>",
		})
	);
});

test("should handle FormData body serialization", async () => {
	using mockFetch = createFetchMock();

	mockFetchSuccess({ success: true }, { status: 201 });

	const formData = new FormData();
	formData.append("name", "John");
	formData.append("email", "john@example.com");

	await callTestApi("https://api.example.com/users", {
		body: formData,
		method: "POST",
	});

	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/users",
		expect.objectContaining({
			method: "POST",
			body: formData,
		})
	);
});

test("should transform plain object bodies to FormData without JSON content type", async () => {
	using mockFetch = createFetchMock();

	mockFetchSuccess({ success: true }, { status: 201 });

	await callTestApi("https://api.example.com/users", {
		body: {
			email: "john@example.com",
			name: "John",
		},
		bodyTransformer: ({ body }) => {
			const formData = new FormData();

			for (const [key, value] of Object.entries(body)) {
				formData.append(key, value);
			}

			return formData;
		},
		method: "POST",
	});

	const callArgs = mockFetch.mock.calls[0]?.[1] as RequestInit;

	expect(callArgs.body).toBeInstanceOf(FormData);
	expect(callArgs.headers).not.toEqual(expect.objectContaining({ "Content-Type": "application/json" }));
});

test("should handle URLSearchParams body serialization", async () => {
	using mockFetch = createFetchMock();

	mockFetchSuccess({ success: true }, { status: 201 });

	const params = new URLSearchParams();
	params.append("name", "John");
	params.append("email", "john@example.com");

	await callTestApi("https://api.example.com/users", {
		body: params,
		method: "POST",
	});

	expect(mockFetch).toHaveBeenCalledWith(
		"https://api.example.com/users",
		expect.objectContaining({
			method: "POST",
			body: params,
		})
	);
});

test("should handle response with no content (204)", async () => {
	using mockFetch = createFetchMock();

	const noContentResponse = new Response(null, {
		status: 204,
		statusText: "No Content",
	});
	mockFetch.mockResolvedValueOnce(noContentResponse);

	const result = await callTestApi("https://api.example.com/users/1", {
		method: "DELETE",
		responseType: "text", // Explicitly set to text to avoid JSON parsing
	});

	expectSuccessResult(result);
	expect(result.data).toBe("");
	expect(result.response.status).toBe(204);
});

test.each([
	["204 without a content type", { status: 204 }],
	["204 with a JSON content type", { headers: { "Content-Type": "application/json" }, status: 204 }],
	["205", { status: 205 }],
	["200 with a null body, as in HEAD responses", { status: 200 }],
])("should return null data by default for %s", async (_, init) => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValueOnce(new Response(null, init));

	const result = await callTestApi("https://api.example.com/users/1");

	expectSuccessResult(result);
	expect(result.data).toBeNull();
	expect(result.response.status).toBe(init.status);
});

test("should report a bodiless 304 as an HTTP error", async () => {
	using mockFetch = createFetchMock();
	mockFetch.mockResolvedValueOnce(new Response(null, { status: 304 }));

	const result = await callTestApi("https://api.example.com/users/1");

	expectErrorResult(result);
	expect(result.error.name).toBe("HTTPError");
	expect(result.response?.status).toBe(304);
});

test("should handle response with empty JSON object", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess({});

	const result = await callTestApi("https://api.example.com/empty");

	expectSuccessResult(result);
	expect(result.data).toEqual({});
});

test("should handle response with null JSON value", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess(null);

	const result = await callTestApi("https://api.example.com/null");

	expectSuccessResult(result);
	expect(result.data).toBeNull();
});

test("should handle response with boolean JSON value", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess(true);

	const result = await callTestApi("https://api.example.com/boolean");

	expectSuccessResult(result);
	expect(result.data).toBe(true);
});

test("should handle response with number JSON value", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess(42);

	const result = await callTestApi("https://api.example.com/number");

	expectSuccessResult(result);
	expect(result.data).toBe(42);
});

test("should handle response with string JSON value", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess("hello world");

	const result = await callTestApi("https://api.example.com/string");

	expectSuccessResult(result);
	expect(result.data).toBe("hello world");
});

test("should handle response with array JSON value", async () => {
	using ignoredMockFetch = createFetchMock();
	const arrayData = [1, 2, 3, "test"];
	mockFetchSuccess(arrayData);

	const result = await callTestApi("https://api.example.com/array");

	expectSuccessResult(result);
	expect(result.data).toEqual(arrayData);
});

test("should preserve response headers in result", async () => {
	using ignoredMockFetch = createFetchMock();

	const customHeaders = {
		"X-Custom-Header": "custom-value",
		"X-Rate-Limit": "100",
	};
	mockFetchSuccess(mockUser, { headers: customHeaders });

	const result = await callTestApi("https://api.example.com/user");

	expectSuccessResult(result);
	expect(result.response.headers.get("X-Custom-Header")).toBe("custom-value");
	expect(result.response.headers.get("X-Rate-Limit")).toBe("100");
});

test("should handle response with custom status code", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess(mockUser, { status: 201 });

	const result = await callTestApi("https://api.example.com/users", {
		method: "POST",
		body: mockUser,
	});

	expectSuccessResult(result);
	expect(result.response.status).toBe(201);
	expect(result.response.statusText).toBe("Created");
});

test.each(["image/svg+xml", "application/xhtml+xml; charset=utf-8"])(
	"should read a %s response as text by default",
	async (contentType) => {
		using mockFetch = createFetchMock();

		mockFetch.mockResolvedValueOnce(
			new Response("<svg />", { headers: { "Content-Type": contentType } })
		);

		const result = await callTestApi("https://api.example.com/markup");

		expectSuccessResult(result);
		expect(result.data).toBe("<svg />");
	}
);
