// Normalizes the Google OAuth return deep link so it always resolves to the sso-callback route.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (__DEV__) console.log("[deep link]", path);
  if (path.includes("sso-callback")) return "/sso-callback";
  return path;
}
