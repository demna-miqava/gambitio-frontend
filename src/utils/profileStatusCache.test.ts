import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profileStatusKey } from "@/constants/queryKeys";
import type { ProfileStatusResponse } from "@/services/user";
import { clearUserStorage, setStorageAccount } from "./userStorage";
import {
  readCachedProfileStatus,
  setProfileStatus,
  syncCachedProfileStatus,
} from "./profileStatusCache";

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

const sampleStatus: ProfileStatusResponse = {
  hasProfile: true,
  user: {
    id: 42,
    username: "magnus",
    email: "magnus@example.com",
    skill: "advanced",
    avatarUrl: null,
    friendCount: 3,
    blitzRating: 1800,
    bulletRating: 1750,
    rapidRating: 1850,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
};

/** What comes back: the profile without its email (see "keeps the email out") */
const restored: ProfileStatusResponse = { ...sampleStatus, user: { ...sampleStatus.user!, email: "" } };

const ENTRY = "gambitio:u:user_a:profile-status:v1:current";

// Writes are for the account that is signed in (as ClerkProviderWithRoutes sets it)
beforeEach(() => setStorageAccount("user_a"));
afterEach(() => setStorageAccount(null));

describe("profileStatusCache", () => {
  it("stores and restores a confirmed profile per Clerk account", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;

    syncCachedProfileStatus("user_a", sampleStatus, getStorage);

    expect(storage.getItem(ENTRY)).not.toBeNull();
    expect(readCachedProfileStatus("user_a", getStorage)).toEqual(restored);
    expect(readCachedProfileStatus("user_b", getStorage)).toBeUndefined();
    expect(readCachedProfileStatus(null, getStorage)).toBeUndefined();
  });

  it("keeps the email out of storage", () => {
    const storage = new MemoryStorage();

    syncCachedProfileStatus("user_a", sampleStatus, () => storage);

    for (let i = 0; i < storage.length; i++) {
      expect(storage.getItem(storage.key(i)!)).not.toContain("magnus@example.com");
    }
  });

  it("writes nothing for an account that is not the one signed in now", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;

    // Signed out since the request was sent
    setStorageAccount(null);
    syncCachedProfileStatus("user_a", sampleStatus, getStorage);
    expect(storage.length).toBe(0);

    // Another account signed in meanwhile
    setStorageAccount("user_b");
    syncCachedProfileStatus("user_a", sampleStatus, getStorage);
    expect(storage.length).toBe(0);
  });

  it("still drops the stored profile of an account that has signed out", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;
    syncCachedProfileStatus("user_a", sampleStatus, getStorage);

    setStorageAccount(null);
    syncCachedProfileStatus("user_a", { hasProfile: false, user: null }, getStorage);

    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();
  });

  it("is removed by clearUserStorage on sign-out or account deletion", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;

    syncCachedProfileStatus("user_a", sampleStatus, getStorage);
    clearUserStorage("user_a", getStorage);

    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();
  });

  it("never caches hasProfile: false and clears any previously cached entry", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;

    syncCachedProfileStatus("user_a", sampleStatus, getStorage);
    syncCachedProfileStatus("user_a", { hasProfile: false, user: null }, getStorage);

    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();
  });

  it("ignores damaged JSON or incomplete payloads", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;

    storage.setItem(ENTRY, "{not json");
    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();

    storage.setItem(ENTRY, JSON.stringify({ hasProfile: true, user: { id: "bad", username: "" } }));
    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();
  });

  it("ignores a profile without the ratings every screen shows", () => {
    const storage = new MemoryStorage();
    const getStorage = () => storage;
    const withoutBlitz: Record<string, unknown> = { ...sampleStatus.user };
    delete withoutBlitz.blitzRating;

    storage.setItem(ENTRY, JSON.stringify({ hasProfile: true, user: { id: 42, username: "magnus" } }));
    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();

    storage.setItem(ENTRY, JSON.stringify({ hasProfile: true, user: withoutBlitz }));
    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();

    storage.setItem(ENTRY, JSON.stringify({ hasProfile: true, user: { ...sampleStatus.user, avatarUrl: 7 } }));
    expect(readCachedProfileStatus("user_a", getStorage)).toBeUndefined();
  });
});

describe("setProfileStatus", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("changes the profile in the query cache and in storage together", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    const queryClient = new QueryClient();
    queryClient.setQueryData(profileStatusKey("user_a"), sampleStatus);

    const next = setProfileStatus(queryClient, "user_a", (old) =>
      old?.user ? { ...old, user: { ...old.user, puzzleRating: 1234 } } : old
    );

    expect(next?.user?.puzzleRating).toBe(1234);
    expect(queryClient.getQueryData<ProfileStatusResponse>(profileStatusKey("user_a"))?.user?.puzzleRating).toBe(1234);
    expect(readCachedProfileStatus("user_a")?.user?.puzzleRating).toBe(1234);
  });

  it("stores nothing when there is no profile status to change", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
    const queryClient = new QueryClient();

    expect(setProfileStatus(queryClient, "user_a", (old) => old)).toBeUndefined();
    expect(storage.length).toBe(0);
  });
});
