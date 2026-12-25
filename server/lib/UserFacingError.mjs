// Only use for text written for the person making the request.
// Never construct this from a provider, database or runtime error.
export class UserFacingError extends Error {}

// Background work can also be returned as part of a successful status response.
export function clientMessage(error) {
  return error instanceof UserFacingError ? error.message : "Something went wrong. Please retry.";
}
