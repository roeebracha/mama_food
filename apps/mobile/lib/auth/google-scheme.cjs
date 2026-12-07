const GOOGLE_SUFFIX = ".apps.googleusercontent.com";

/** Reversed client id. Shared with app.config, which Node evaluates as CJS. */
function reversedGoogleScheme(clientId) {
  if (typeof clientId !== "string" || !clientId.endsWith(GOOGLE_SUFFIX)) {
    return null;
  }
  const prefix = clientId.slice(0, -GOOGLE_SUFFIX.length);
  if (!/^[A-Za-z0-9-]+$/.test(prefix)) {
    return null;
  }
  return `com.googleusercontent.apps.${prefix}`;
}

module.exports = { reversedGoogleScheme };
