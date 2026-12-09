import type { QueryClient } from "@tanstack/react-query";
import { profileStatusKey } from "@/constants/queryKeys";
import type { ProfileStatusResponse } from "@/services/user";
import { getStorageAccount, userStore } from "./userStorage";

// The version goes up when the stored shape changes: an entry written by an
// older build is then never read as today's
const KIND = "profile-status:v1";
const ENTRY_KEY = "current";

type GetStorage = () => Storage;

const storeFor = (clerkUserId: string, getStorage?: GetStorage) =>
  userStore(KIND, {
    maxEntries: 1,
    getAccount: () => clerkUserId,
    ...(getStorage && { getStorage }),
  });

const isValidCachedProfile = (value: unknown): value is ProfileStatusResponse => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.hasProfile !== true) return false;
  const user = candidate.user;
  if (!user || typeof user !== "object") return false;
  const record = user as Record<string, unknown>;
  const isNumber = (field: unknown) => typeof field === "number" && Number.isFinite(field);
  // The fields User requires: the app renders from this before the server
  // has answered, so nothing it reads without a fallback may be missing
  return (
    isNumber(record.id) &&
    typeof record.username === "string" &&
    record.username.length > 0 &&
    typeof record.email === "string" &&
    typeof record.skill === "string" &&
    (record.avatarUrl === null || typeof record.avatarUrl === "string") &&
    isNumber(record.friendCount) &&
    isNumber(record.blitzRating) &&
    isNumber(record.bulletRating) &&
    isNumber(record.rapidRating) &&
    typeof record.createdAt === "string"
  );
};

/**
 * Reads the last confirmed chess profile for this Clerk account from
 * per-account storage, so returning signed-in visits can render the app
 * immediately while GET /users/status refreshes in the background.
 *
 * Only confirmed profiles (`hasProfile: true`) are cached; a missing profile
 * is never cached so finishing setup on another device isn't masked here.
 */
export const readCachedProfileStatus = (
  clerkUserId: string | null | undefined,
  getStorage?: GetStorage
): ProfileStatusResponse | undefined => {
  if (!clerkUserId) return undefined;
  const raw = storeFor(clerkUserId, getStorage).get(ENTRY_KEY);
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValidCachedProfile(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Persists a confirmed profile for this Clerk account (while it is the one
 * signed in), or clears the cached entry if the server reports the account
 * no longer has a profile.
 */
export const syncCachedProfileStatus = (
  clerkUserId: string | null | undefined,
  status: ProfileStatusResponse,
  getStorage?: GetStorage
): void => {
  if (!clerkUserId) return;
  const store = storeFor(clerkUserId, getStorage);
  if (!status.hasProfile || !status.user) {
    store.remove(ENTRY_KEY);
    return;
  }
  // Only for the account signed in right now. A status asked for before
  // signing out can arrive after it, when clearUserStorage has already run:
  // writing it then would leave the profile behind for whoever uses the
  // browser next
  if (getStorageAccount() !== clerkUserId) return;
  // The email stays out: it is the one private field, and useUser falls back
  // to Clerk's when the profile has none
  store.set(ENTRY_KEY, JSON.stringify({ ...status, user: { ...status.user, email: "" } }));
};

/**
 * Changes the profile status held in the query cache (as setQueryData does)
 * and the stored copy with it, so the next visit starts from the same values.
 */
export const setProfileStatus = (
  queryClient: QueryClient,
  clerkUserId: string | null | undefined,
  updater:
    | ProfileStatusResponse
    | ((old: ProfileStatusResponse | undefined) => ProfileStatusResponse | undefined)
): ProfileStatusResponse | undefined => {
  const next = queryClient.setQueryData<ProfileStatusResponse>(profileStatusKey(clerkUserId), updater);
  if (next) syncCachedProfileStatus(clerkUserId, next);
  return next;
};
