import { expect, test } from "vitest";
import { z } from "zod";
import { expectSuccessResult } from "../test-setup/assertions";
import { callTestApi, createTestFetchClient } from "../test-setup/callapi-setup";
import {
	createFetchMock,
	getHeadersFromCall,
	mockFetchSequence,
	mockFetchSuccess,
} from "../test-setup/fetch-mock";
import { mockAuthToken, mockBasicAuth, mockCustomAuth, mockUser } from "../test-setup/fixtures";

test("Bearer token as string sets Authorization header correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", { auth: mockAuthToken });

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Bearer ${mockAuthToken}` }));
});

test("Bearer token with auth object sets Authorization header correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: { value: mockAuthToken, type: "Bearer" },
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Bearer ${mockAuthToken}` }));
});

test("Bearer token with function value resolves and sets header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: { value: () => mockAuthToken, type: "Bearer" },
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Bearer ${mockAuthToken}` }));
});

test("Bearer token with async function resolves and sets header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getTokenAsync = async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return mockAuthToken;
	};

	await callTestApi("https://api.example.com/users/1", {
		auth: { value: getTokenAsync, type: "Bearer" },
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Bearer ${mockAuthToken}` }));
});

test("Bearer token with undefined value does not set Authorization header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: { value: undefined, type: "Bearer" },
	});

	const callArgs = mockFetch.mock.calls[0]?.[1] as RequestInit;
	const headers = callArgs.headers as Record<string, string>;
	expect(headers.Authorization).toBeUndefined();
});

test("Null auth does not set Authorization header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", { auth: null });

	const headers = getHeadersFromCall(mockFetch);
	expect(headers.Authorization).toBeUndefined();
});

test("Structured auth with a null value does not set Authorization header", async () => {
	using mockFetch = createFetchMock();

	for (const auth of [
		{ type: "Bearer", value: null },
		{ type: "Token", value: null },
		{ prefix: null, type: "Custom", value: "secret" },
		{ password: "secret", type: "Basic", username: null },
	] as const) {
		mockFetchSuccess(mockUser);
		await callTestApi("https://api.example.com/users/1", { auth });
	}

	for (const call of mockFetch.mock.calls) {
		const headers = call[1]?.headers as Record<string, string>;
		expect(headers.Authorization).toBeUndefined();
	}
});

test("Empty auth values remain valid supplied values", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", { auth: "" });

	const headers = getHeadersFromCall(mockFetch);
	expect(headers.Authorization).toBe("Bearer ");
});

test("Basic auth with username and password encodes correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			password: mockBasicAuth.password,
			type: "Basic",
			username: mockBasicAuth.username,
		},
	});

	const expectedEncoded = btoa(`${mockBasicAuth.username}:${mockBasicAuth.password}`);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("Basic auth with function values resolves and encodes correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getUsername = () => mockBasicAuth.username;
	const getPassword = () => mockBasicAuth.password;

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			password: getPassword,
			type: "Basic",
			username: getUsername,
		},
	});

	const expectedEncoded = btoa(`${mockBasicAuth.username}:${mockBasicAuth.password}`);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("Basic auth with async functions resolves and encodes correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getUsernameAsync = async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return mockBasicAuth.username;
	};

	const getPasswordAsync = async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return mockBasicAuth.password;
	};

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			password: getPasswordAsync,
			type: "Basic",
			username: getUsernameAsync,
		},
	});

	const expectedEncoded = btoa(`${mockBasicAuth.username}:${mockBasicAuth.password}`);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("Basic auth with empty username encodes correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			password: "password",
			type: "Basic",
			username: "",
		},
	});

	const expectedEncoded = btoa(":password");
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("Token auth with value sets Authorization header correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: { type: "Token", value: mockAuthToken },
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Token ${mockAuthToken}` }));
});

test("Token auth with function value resolves and sets header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: { type: "Token", value: () => mockAuthToken },
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Token ${mockAuthToken}` }));
});

test("Token auth with async function resolves and sets header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getTokenAsync = async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return mockAuthToken;
	};

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			type: "Token",
			value: getTokenAsync,
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Token ${mockAuthToken}` }));
});

test("Token auth with undefined value does not set Authorization header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			type: "Token",
			value: undefined,
		},
	});

	const callArgs = mockFetch.mock.calls[0]?.[1] as RequestInit;
	const headers = callArgs.headers as Record<string, string>;
	expect(headers.Authorization).toBeUndefined();
});

test("Custom auth with prefix and value sets Authorization header correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			prefix: mockCustomAuth.prefix,
			type: "Custom",
			value: mockCustomAuth.value,
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(
		expect.objectContaining({ Authorization: `${mockCustomAuth.prefix} ${mockCustomAuth.value}` })
	);
});

test("Custom auth with function values resolves and sets header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getPrefix = () => mockCustomAuth.prefix;
	const getValue = () => mockCustomAuth.value;

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			prefix: getPrefix,
			type: "Custom",
			value: getValue,
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(
		expect.objectContaining({ Authorization: `${mockCustomAuth.prefix} ${mockCustomAuth.value}` })
	);
});

test("Custom auth with async functions resolves and sets header", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getPrefixAsync = async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return mockCustomAuth.prefix;
	};

	const getValueAsync = async () => {
		await new Promise((resolve) => setTimeout(resolve, 10));
		return mockCustomAuth.value;
	};

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			prefix: getPrefixAsync,
			type: "Custom",
			value: getValueAsync,
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(
		expect.objectContaining({ Authorization: `${mockCustomAuth.prefix} ${mockCustomAuth.value}` })
	);
});

test("Custom auth with different prefix formats works correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			prefix: "X-API-Key",
			type: "Custom",
			value: "secret-key-123",
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: "X-API-Key secret-key-123" }));
});

test("createFetchClient inherits auth from base config", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const client = createTestFetchClient({
		auth: {
			value: mockAuthToken,
			type: "Bearer",
		},
		baseURL: "https://api.example.com",
	});

	const result = await client("/users/1");

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Bearer ${mockAuthToken}` }));
	expectSuccessResult(result);
});

test("instance auth overrides base auth in createFetchClient", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const client = createTestFetchClient({
		auth: {
			value: "base-token",
			type: "Bearer",
		},
		baseURL: "https://api.example.com",
	});

	await client("/users/1", {
		auth: {
			value: "instance-token",
			type: "Bearer",
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: "Bearer instance-token" }));
});

test("instance auth can use different type than base auth", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const client = createTestFetchClient({
		auth: {
			value: mockAuthToken,
			type: "Bearer",
		},
		baseURL: "https://api.example.com",
	});

	await client("/users/1", {
		auth: {
			password: mockBasicAuth.password,
			type: "Basic",
			username: mockBasicAuth.username,
		},
	});

	const expectedEncoded = btoa(`${mockBasicAuth.username}:${mockBasicAuth.password}`);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("async auth function that throws propagates error", async () => {
	using ignoredMockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const getTokenWithError = () => {
		throw new Error("Auth token retrieval failed");
	};

	await expect(
		callTestApi("https://api.example.com/users/1", {
			auth: {
				value: getTokenWithError,
				type: "Bearer",
			},
			throwOnError: true,
		})
	).rejects.toThrow("Auth token retrieval failed");
});

test("Basic auth with special characters in password encodes correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const specialPassword = "p@ssw0rd!#$%";

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			password: specialPassword,
			type: "Basic",
			username: "user",
		},
	});

	const expectedEncoded = btoa(`user:${specialPassword}`);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("Custom auth with special characters in value works correctly", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const specialValue = "key-with-special-chars!@#$%^&*()";

	await callTestApi("https://api.example.com/users/1", {
		auth: {
			prefix: "X-Special",
			type: "Custom",
			value: specialValue,
		},
	});

	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `X-Special ${specialValue}` }));
});

test("Auth getter can return a whole auth object", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	await callTestApi("https://api.example.com/users/1", {
		auth: () => Promise.resolve({ type: "Basic" as const, ...mockBasicAuth }),
	});

	const expectedEncoded = globalThis.btoa(`${mockBasicAuth.username}:${mockBasicAuth.password}`);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Basic ${expectedEncoded}` }));
});

test("Auth schema checks the value an auth getter returns", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const result = await callTestApi("https://api.example.com/users/1", {
		auth: () => ` ${mockAuthToken} `,
		schema: { auth: z.string().trim() },
	});

	expectSuccessResult(result);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers).toEqual(expect.objectContaining({ Authorization: `Bearer ${mockAuthToken}` }));
});

test("Auth schema checks auth object fields after their getters run", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const result = await callTestApi("https://api.example.com/users/1", {
		auth: { password: () => mockBasicAuth.password, type: "Basic", username: mockBasicAuth.username },
		schema: {
			auth: z.object({ password: z.string(), type: z.literal("Basic"), username: z.string() }),
		},
	});

	expectSuccessResult(result);
	const headers = getHeadersFromCall(mockFetch);
	expect(headers.Authorization).toMatch(/^Basic /);
});

test("Auth schema rejects a wrong value from an auth getter", async () => {
	using mockFetch = createFetchMock();
	mockFetchSuccess(mockUser);

	const result = await callTestApi("https://api.example.com/users/1", {
		auth: () => "",
		schema: { auth: z.string().min(1) },
	});

	expect(result.error?.name).toBe("ValidationError");
	expect(mockFetch).not.toHaveBeenCalled();
});

test("Hooks see the auth option as passed, and retries run its getter again", async () => {
	using mockFetch = createFetchMock();

	mockFetchSequence([
		{ data: { message: "Server error" }, status: 500 },
		{ data: mockUser, status: 200 },
	]);

	let tokenCount = 0;
	const authGetter = () => `token-${++tokenCount}`;
	const authOptionsSeen: unknown[] = [];

	await callTestApi("https://api.example.com/users/1", {
		auth: authGetter,
		onRequest: ({ options }) => {
			authOptionsSeen.push(options.auth);
		},
		onResponse: ({ options }) => {
			authOptionsSeen.push(options.auth);
		},
		retryAttempts: 1,
		retryDelay: 0,
		retryStatusCodes: [500],
		schema: { auth: z.string() },
	});

	expect(authOptionsSeen).toEqual([authGetter, authGetter, authGetter, authGetter]);
	expect(getHeadersFromCall(mockFetch, 0).Authorization).toBe("Bearer token-1");
	expect(getHeadersFromCall(mockFetch, 1).Authorization).toBe("Bearer token-2");
});
