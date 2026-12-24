import type { Awaitable, SatisfiesStrictOnValue } from "@zayne-labs/toolkit-type-helpers";

export type CacheEntry = {
	body: string | null;
	headers: Array<[string, string]>;
	status: number;
	statusText: string;

	/**
	 * When the response was stored, in milliseconds since the epoch
	 */
	timestamp: number;
};

export type CacheStore = {
	/**
	 * Removes every cached response. Not used by the plugin, only by your own code
	 */
	clear?: () => Awaitable<void>;

	/**
	 * Removes a single cached response. Not used by the plugin, only by your own code
	 */
	delete?: (key: string) => Awaitable<void>;

	/**
	 * Returns a cached response, or nothing when there is none. Expired ones are handled by the plugin
	 */
	get: (key: string) => Awaitable<CacheEntry | null | undefined>;

	/**
	 * Stores a response, replacing any existing one with the same key
	 */
	set: (key: string, entry: CacheEntry) => Awaitable<void>;
};

/**
 * @description Types a custom store, and remembers whether it has `clear` and `delete`
 */
export const defineCacheStore = <TCacheStore extends CacheStore>(
	store: SatisfiesStrictOnValue<TCacheStore, CacheStore>
) => store;

export const createMemoryCacheStore = (
	options: {
		/**
		 * How many responses to keep. Once full, the least recently used one is removed
		 * @default 500
		 */
		maxEntries?: number;
	} = {}
) => {
	const { maxEntries = 500 } = options;

	const entries = new Map<string, CacheEntry>();

	// == A Map keeps insertion order, so adding an entry again marks it as the most recently used
	const setAsMostRecent = (key: string, entry: CacheEntry) => {
		entries.delete(key);
		entries.set(key, entry);
	};

	return defineCacheStore({
		clear: () => entries.clear(),
		delete: (key) => void entries.delete(key),

		get: (key) => {
			const entry = entries.get(key);

			entry && setAsMostRecent(key, entry);

			return entry;
		},

		set: (key, entry) => {
			setAsMostRecent(key, entry);

			const [leastRecentKey] = entries.keys();

			if (entries.size > maxEntries && leastRecentKey !== undefined) {
				entries.delete(leastRecentKey);
			}
		},
	});
};

const getLocalStorage = () => {
	try {
		return globalThis.localStorage as Storage | undefined;
	} catch {
		// == Some browsers throw on access when storage is blocked
		return null;
	}
};

/**
 * @description Keeps responses in `localStorage`, or in memory where it isn't available, such as on a server
 */
export const createLocalStorageCacheStore = (
	options: {
		/**
		 * Added to the start of every key, so `clear` only removes cached responses
		 * @default "callapi-cache:"
		 */
		prefix?: string;

		/**
		 * Any storage with the same methods, e.g. `sessionStorage`
		 * @default localStorage
		 */
		storage?: Pick<Storage, "getItem" | "key" | "length" | "removeItem" | "setItem">;
	} = {}
) => {
	const { prefix = "callapi-cache:", storage = getLocalStorage() } = options;

	if (!storage) {
		return createMemoryCacheStore();
	}

	const getOwnKeys = () => {
		return [...Array<undefined>(storage.length)]
			.map((_, index) => storage.key(index))
			.filter((key): key is string => key?.startsWith(prefix) ?? false);
	};

	return defineCacheStore({
		clear: () => {
			for (const key of getOwnKeys()) {
				storage.removeItem(key);
			}
		},

		delete: (key) => storage.removeItem(`${prefix}${key}`),

		get: (key) => {
			const serializedEntry = storage.getItem(`${prefix}${key}`);

			return serializedEntry ? (JSON.parse(serializedEntry) as CacheEntry) : null;
		},

		set: (key, entry) => {
			storage.setItem(`${prefix}${key}`, JSON.stringify(entry));
		},
	});
};
