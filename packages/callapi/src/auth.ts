/* eslint-disable perfectionist/sort-object-types -- Avoid Sorting for now */

import type { Awaitable } from "./types/type-helpers";
import { isFunction, isObject } from "./utils/guards";

type PossibleAuthValue = string | null | undefined;

type PossibleAuthValueOrGetter<TValue = PossibleAuthValue> = Awaitable<TValue> | (() => Awaitable<TValue>);

// export type BearerOrTokenAuth =
// 	| {
// 			type?: "Bearer" | undefined;
// 			bearer?: PossibleAuthValueOrGetter;
// 			token?: never;
// 	  }
// 	| {
// 			type?: "Token";
// 			bearer?: never;
// 			token?: PossibleAuthValueOrGetter;
// 	  };

export type BearerAuth = {
	type: "Bearer";
	value: PossibleAuthValue;
};

export type TokenAuth = {
	type: "Token";
	value: PossibleAuthValue;
};

export type BasicAuth = {
	type: "Basic";
	username: PossibleAuthValue;
	password: PossibleAuthValue;
};

/**
 * Custom auth
 *
 * @example
 * ```ts
 * {
 *  type: "Custom",
 *  prefix: "Token",
 *  value: "token"
 * }
 * ```
 */
export type CustomAuth = {
	type: "Custom";
	prefix: PossibleAuthValue;
	value: PossibleAuthValue;
};

/**
 * The auth value after every getter has run, which is what an `auth` schema checks
 */
// eslint-disable-next-line perfectionist/sort-union-types -- Let the first one be first
export type ResolvedAuthOption = PossibleAuthValue | BearerAuth | TokenAuth | BasicAuth | CustomAuth;

type WithFieldGetters<TAuth> = {
	[TKey in keyof TAuth]: TKey extends "type" ? TAuth[TKey] : PossibleAuthValueOrGetter<TAuth[TKey]>;
};

export type AuthOptionFor<TResolvedAuth> =
	PossibleAuthValueOrGetter<TResolvedAuth> | WithFieldGetters<TResolvedAuth>;

export type AuthOption = AuthOptionFor<ResolvedAuthOption>;

const resolveAuthValue = <TValue>(value: PossibleAuthValueOrGetter<TValue>) =>
	isFunction(value) ? value() : value;

const isMissingAuthValue = (value: unknown) => value == null;

export const resolveAuth = async (auth: AuthOption | undefined): Promise<ResolvedAuthOption> => {
	const authValue = await resolveAuthValue(auth);

	if (!isObject(authValue)) {
		return authValue;
	}

	const resolvedEntries = await Promise.all(
		Object.entries(authValue).map(async ([key, value]) => [key, await resolveAuthValue(value)] as const)
	);

	return Object.fromEntries(resolvedEntries) as ResolvedAuthOption;
};

type AuthHeaderObject = {
	Authorization: string;
};

export const getAuthHeader = (auth: ResolvedAuthOption): AuthHeaderObject | undefined => {
	if (isMissingAuthValue(auth)) return;

	if (!isObject(auth)) {
		return {
			Authorization: `Bearer ${auth}`,
		};
	}

	switch (auth.type) {
		case "Basic": {
			const { password, username } = auth;

			if (isMissingAuthValue(username) || isMissingAuthValue(password)) return;

			return {
				Authorization: `Basic ${globalThis.btoa(`${username}:${password}`)}`,
			};
		}

		case "Bearer": {
			const { value } = auth;

			if (isMissingAuthValue(value)) return;

			return {
				Authorization: `Bearer ${value}`,
			};
		}

		case "Custom": {
			const { prefix, value } = auth;

			if (isMissingAuthValue(prefix) || isMissingAuthValue(value)) return;

			return {
				Authorization: `${prefix} ${value}`,
			};
		}

		case "Token": {
			const { value } = auth;

			if (isMissingAuthValue(value)) return;

			return {
				Authorization: `Token ${value}`,
			};
		}

		default: {
			auth satisfies never;
			return undefined;
		}
	}
};
