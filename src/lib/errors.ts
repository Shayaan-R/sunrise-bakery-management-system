/** A business-rule violation whose message is safe to show to the user. */
export class RuleError extends Error {}

/** Raised when the user is not signed in or lacks the required permission. */
export class AuthError extends Error {}
