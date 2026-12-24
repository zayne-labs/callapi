import type { AuthFailureReason } from "./auth";

export class AuthFailureError extends Error {
	/**
	 * `true` when the user shouldn't be told: another request already reported it, or the page is exempt
	 */
	isSilent: boolean;

	override name = "AuthFailureError";

	reason: AuthFailureReason;

	constructor(message: string, info: { isSilent: boolean; reason: AuthFailureReason }) {
		super(message);
		this.isSilent = info.isSilent;
		this.reason = info.reason;
	}
}
