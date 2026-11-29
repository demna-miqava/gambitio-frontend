import axios, { isAxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import { API_BASE_URL } from "@/constants/apiConfig";
import { recordServerDate } from "@/utils/serverClock";

/** `skipCache`: a newly issued token, not the one Clerk is holding */
type TokenGetter = (options?: { skipCache?: boolean }) => Promise<string | null>;
let getAuthToken: TokenGetter | null = null;

/** Called by ClerkProviderWithRoutes so API calls can attach the session token. */
export const setAuthTokenGetter = (getter: TokenGetter | null) => {
  getAuthToken = getter;
};

/**
 * The session token, or null when there is none or it can't be had (Clerk
 * unreachable): the request still goes out. Public routes need no token,
 * and the others answer 401.
 */
const sessionToken = async (options?: { skipCache?: boolean }): Promise<string | null> => {
  try {
    return (await getAuthToken?.(options)) ?? null;
  } catch {
    return null;
  }
};

/**
 * A request the API hasn't answered by then has hung (a dropped connection
 * the browser hasn't noticed): fail it, so the page shows an error and Retry
 * instead of loading forever. Far above any real answer, a cold start
 * included; every request is small JSON (no uploads). A call can set its own.
 */
const DEFAULT_TIMEOUT_MS = 30_000;

export const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT_MS,
});

/** A request already sent again with a new token (see the 401 below): never a third time */
type SentRequest = InternalAxiosRequestConfig & { sentAgainWithNewToken?: boolean };

// Authenticate with a bearer token rather than cookies, so the API works on
// a different domain than the frontend.
axiosInstance.interceptors.request.use(async (config: SentRequest) => {
  if (config.sentAgainWithNewToken) return config;
  const token = await sessionToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Every response's Date header tells how far this device's clock is off
// (see serverClock); errors carry one too
axiosInstance.interceptors.response.use(
  (response) => {
    recordServerDate(response.headers?.date);
    return response;
  },
  async (error) => {
    if (isAxiosError(error)) {
      recordServerDate(error.response?.headers?.date);
      const request: SentRequest | undefined = error.config;
      const hadToken = Boolean(request?.headers?.has("Authorization"));
      // The error carries the request it answers, session token included,
      // and callers log errors whole (console.error(error)): a console
      // screenshot or a pasted log must not hold a working token
      request?.headers?.delete("Authorization");
      // 401 with a token: it ran out on the way (they last about a minute).
      // The API refuses before doing anything, so the request is sent once
      // more with a new token, if there is one (not when signed out).
      if (error.response?.status === 401 && request && hadToken && !request.sentAgainWithNewToken) {
        const token = await sessionToken({ skipCache: true });
        if (token) {
          request.sentAgainWithNewToken = true;
          request.headers.set("Authorization", `Bearer ${token}`);
          return axiosInstance.request(request);
        }
      }
    }
    return Promise.reject(error);
  }
);

export const apiRequest = async <T>(
  method: "get" | "post" | "put" | "patch" | "delete",
  url: string,
  config: AxiosRequestConfig = {}
): Promise<T> => {
  const response = await axiosInstance.request<T>({ ...config, method, url });
  return response.data;
};
