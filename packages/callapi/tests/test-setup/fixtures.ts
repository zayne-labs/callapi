// Mock user data
export const mockUser = {
	active: true,
	createdAt: "2024-01-01T00:00:00Z",
	email: "john@example.com",
	id: 1,
	name: "John Doe",
} as const;

export const mockUsers = [
	mockUser,
	{
		active: false,
		createdAt: "2024-01-02T00:00:00Z",
		email: "jane@example.com",
		id: 2,
		name: "Jane Smith",
	},
	{
		active: true,
		createdAt: "2024-01-03T00:00:00Z",
		email: "bob@example.com",
		id: 3,
		name: "Bob Johnson",
	},
] as const;

// Mock error responses
export const mockError = {
	code: "VALIDATION_ERROR",
	details: {
		field: "email",
		issue: "Invalid email format",
	},
	message: "Invalid input data",
} as const;

export const mockHTTPError = {
	error: "Not Found",
	message: "The requested resource was not found",
	statusCode: 404,
} as const;

export const mockServerError = {
	error: "Internal Server Error",
	message: "An unexpected error occurred",
	statusCode: 500,
	timestamp: "2024-01-01T00:00:00Z",
} as const;

// Mock authentication data
export const mockAuthToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test.token";

export const mockBasicAuth = {
	password: "testpass123",
	username: "testuser",
} as const;

export const mockCustomAuth = {
	prefix: "Custom",
	value: "custom-auth-value",
} as const;
