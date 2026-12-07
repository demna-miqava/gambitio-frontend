/**
 * Whether this browser may hold a Clerk session, known before Clerk's script
 * has loaded. Clerk keeps the time the session last changed in a
 * "__client_uat" cookie (and a copy with a per-instance suffix), set to 0
 * when signed out. Only a hint, for what to show while Clerk loads: Clerk
 * has the answer once it does.
 */
export function mayBeSignedIn(
  cookies: string = typeof document === "undefined" ? "" : document.cookie
): boolean {
  return cookies.split(";").some((pair) => {
    const [name = "", value = ""] = pair.trim().split("=");
    return name.startsWith("__client_uat") && value !== "" && value !== "0";
  });
}
