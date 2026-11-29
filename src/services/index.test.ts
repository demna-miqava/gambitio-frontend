import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, axiosInstance, setAuthTokenGetter } from ".";

/** The Authorization header of every request that reached the network */
let sent: (string | undefined)[] = [];

const authorizationOf = (config: InternalAxiosRequestConfig) =>
  (config.headers.get("Authorization") as string | undefined) ?? undefined;

const answer = (config: InternalAxiosRequestConfig, status: number, data: unknown = {}) => {
  const response = { data, status, statusText: "", headers: new AxiosHeaders(), config };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, null, response));
};

/** An API that answers each request in turn with the next of `statuses` (the last one from then on) */
const api = (...statuses: number[]) => {
  let call = 0;
  const adapter: AxiosAdapter = (config) => {
    sent.push(authorizationOf(config));
    return answer(config, statuses[Math.min(call++, statuses.length - 1)], { ok: true });
  };
  axiosInstance.defaults.adapter = adapter;
};

const originalAdapter = axiosInstance.defaults.adapter;
beforeEach(() => {
  sent = [];
});
afterEach(() => {
  axiosInstance.defaults.adapter = originalAdapter;
  setAuthTokenGetter(null);
});

describe("the API client's session token", () => {
  it("sends the session token", async () => {
    api(200);
    setAuthTokenGetter(async () => "token-1");
    await expect(apiRequest("get", "/games")).resolves.toEqual({ ok: true });
    expect(sent).toEqual(["Bearer token-1"]);
  });

  it("still sends a request when the token can't be had", async () => {
    api(200);
    setAuthTokenGetter(() => Promise.reject(new Error("Clerk: network error")));
    await expect(apiRequest("get", "/shared/abc")).resolves.toEqual({ ok: true });
    expect(sent).toEqual([undefined]);
  });

  it("tries once more with a new token after a 401", async () => {
    api(401, 200);
    const getToken = vi.fn(async (options?: { skipCache?: boolean }) => (options?.skipCache ? "fresh" : "stale"));
    setAuthTokenGetter(getToken);
    await expect(apiRequest("post", "/games/1/review", { data: { a: 1 } })).resolves.toEqual({ ok: true });
    expect(sent).toEqual(["Bearer stale", "Bearer fresh"]);
    expect(getToken).toHaveBeenCalledWith({ skipCache: true });
  });

  it("gives up after that one try, and keeps the token out of the error", async () => {
    api(401);
    setAuthTokenGetter(async (options?: { skipCache?: boolean }) => (options?.skipCache ? "fresh" : "stale"));
    const error = await apiRequest("get", "/games").catch((e: AxiosError) => e);
    expect((error as AxiosError).response?.status).toBe(401);
    expect(sent).toEqual(["Bearer stale", "Bearer fresh"]);
    expect((error as AxiosError).config?.headers.has("Authorization")).toBe(false);
  });

  it("doesn't try again when no token was sent, or no new one can be had", async () => {
    api(401);
    setAuthTokenGetter(async () => null);
    await expect(apiRequest("get", "/games")).rejects.toMatchObject({ response: { status: 401 } });
    expect(sent).toEqual([undefined]);

    sent = [];
    setAuthTokenGetter((options?: { skipCache?: boolean }) =>
      options?.skipCache ? Promise.reject(new Error("signed out")) : Promise.resolve("stale")
    );
    await expect(apiRequest("get", "/games")).rejects.toMatchObject({ response: { status: 401 } });
    expect(sent).toEqual(["Bearer stale"]);
  });

  it("leaves other errors alone", async () => {
    api(403);
    setAuthTokenGetter(async () => "token-1");
    await expect(apiRequest("get", "/games")).rejects.toMatchObject({ response: { status: 403 } });
    expect(sent).toEqual(["Bearer token-1"]);
  });
});
