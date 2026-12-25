/**
 * Test setup file with global mocks and configuration
 * This file is loaded before all tests to set up the testing environment
 */

import { vi } from "vitest";

// Global fetch mock - we only need to mock the actual network calls
export const mockFetch = vi.fn();
