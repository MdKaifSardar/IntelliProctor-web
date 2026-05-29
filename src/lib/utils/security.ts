import crypto from "crypto";

const SECRET_KEY = process.env.JUDGE0_CALLBACK_SECRET || "default_secret_key_change_me";

/**
 * Generates a secure HMAC signature for the Judge0 callback URL.
 */
export function generateCallbackSignature(sessionId: string, questionId: string): string {
  return crypto
    .createHmac("sha256", SECRET_KEY)
    .update(`${sessionId}:${questionId}`)
    .digest("hex");
}

/**
 * Verifies if a given signature is valid for a session and question.
 */
export function verifyCallbackSignature(
  sessionId: string,
  questionId: string,
  signature: string
): boolean {
  const expected = generateCallbackSignature(sessionId, questionId);
  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (sigBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
}

