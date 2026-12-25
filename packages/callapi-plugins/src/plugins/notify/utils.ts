import type { CallApiResultErrorVariant } from "@zayne-labs/callapi";
import { isHTTPError } from "@zayne-labs/callapi/utils";
import { isFunction, isObject, isString } from "@zayne-labs/toolkit-type-helpers";
import type { NotifyToggles } from "./notify";

export type PossibleError<TErrorData> = CallApiResultErrorVariant<TErrorData>["error"];

type Messages = string | string[] | null | undefined;

export type MessageOption<TValue> = Messages | ((value: TValue) => Messages);

export const defaultGetErrorMessages = (error: PossibleError<unknown>) => {
	const errors =
		isHTTPError(error) && isObject(error.errorData) && "errors" in error.errorData ?
			error.errorData.errors
		:	null;

	if (!isObject(errors)) {
		return error.message;
	}

	const messages = Object.values(errors)
		.flat()
		.filter((message) => isString(message));

	return messages.length > 0 ? messages : error.message;
};

export const defaultGetSuccessMessage = (data: unknown) => {
	return isObject(data) && "message" in data && isString(data.message) ? data.message : null;
};

export const resolveMessages = <TValue>(option: MessageOption<TValue>, value: TValue) => {
	const messages = isFunction(option) ? option(value) : option;

	return [messages].flat();
};

export const getToggle = (toggles: NotifyToggles | undefined, type: "error" | "success") => {
	return toggles?.[type] ?? toggles?.errorAndSuccess;
};
