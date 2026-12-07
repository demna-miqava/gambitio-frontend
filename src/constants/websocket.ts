/** How far a retry delay may stray from its nominal value, either way */
export const RECONNECT_JITTER = 0.3;

/**
 * `ms` moved by up to ±30% at random, so clients that lost their sockets at
 * the same moment (a redeploy, a server restart) don't all retry at the same
 * instant.
 */
export const withJitter = (ms: number, random: () => number = Math.random) =>
  Math.round(ms * (1 - RECONNECT_JITTER + 2 * RECONNECT_JITTER * random()));

/** 1s, 2s, 4s ... capped at `capMs`, then jittered. */
export const backoffDelay = (attempt: number, capMs: number, random: () => number = Math.random) =>
  withJitter(Math.min(1000 * 2 ** Math.max(0, attempt), capMs), random);

const GAME_RECONNECT_CAP_MS = 10_000;

/**
 * Reconnect options for long-lived sockets (game, study). Auth is checked
 * before the upgrade, so a rejected token shows up as a failed connect; each
 * retry fetches a fresh token, which fixes expired ones.
 * 20 attempts at about 1s, 2s, 4s ... capped at 10s is about three minutes;
 * after that the game page shows "Connection lost" with a Reload button.
 */
export const RECONNECT_OPTIONS = {
  shouldReconnect: () => true,
  reconnectAttempts: 20,
  reconnectInterval: (attempt: number) => backoffDelay(attempt, GAME_RECONNECT_CAP_MS),
};

const NOTIFICATIONS_RECONNECT_CAP_MS = 30_000;

/**
 * The notifications socket (challenges, friend requests, game starts) never
 * gives up: it keeps retrying every ~30s at most, and reconnects at once when
 * the browser comes back online or the tab is shown again (see
 * useNotificationWebSocket). The one time it lets go by itself is in a tab
 * left hidden (NOTIFICATIONS_HIDDEN_CLOSE_MS).
 */
export const NOTIFICATIONS_RECONNECT_OPTIONS = {
  shouldReconnect: () => true,
  reconnectAttempts: Number.POSITIVE_INFINITY,
  reconnectInterval: (attempt: number) => backoffDelay(attempt, NOTIFICATIONS_RECONNECT_CAP_MS),
};

/**
 * A tab hidden for this long lets go of its notifications socket, and takes
 * it up again when shown. Open sockets are what keep the backend's container
 * awake (and billed), so a tab forgotten in the background would hold it up
 * for days. The price: from then on the player counts as offline, so friends
 * don't see them as online and can't challenge them until they come back.
 */
export const NOTIFICATIONS_HIDDEN_CLOSE_MS = 5 * 60_000;

/**
 * Sent with the notifications socket's address (?v=). The backend's Worker
 * refuses sockets from builds below its MIN_NOTIFICATIONS_CLIENT
 * (worker/clientVersion.ts), which is how a tab still running an old build
 * is kept from holding the container awake after a release. Raise both
 * together when this socket's behaviour changes in a way old tabs must not
 * keep. 2: a hidden tab lets go of the socket.
 */
export const NOTIFICATIONS_CLIENT_VERSION = 2;

/**
 * For a socket whose frames are all handled in onMessage: react-use-websocket
 * otherwise also stores each one as lastMessage, a synchronous re-render
 * (flushSync) of the component holding the socket, plus a second JSON.parse,
 * per frame. Only for sockets nothing reads lastMessage or lastJsonMessage of,
 * and whose onMessage changes what is shown through state, not refs alone.
 */
export const ON_MESSAGE_ONLY = {
  filter: () => false,
  disableJson: true,
};

