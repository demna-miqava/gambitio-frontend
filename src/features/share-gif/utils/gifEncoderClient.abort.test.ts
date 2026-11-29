import { describe, expect, test } from "vitest";
import { EncoderWorkerError, createWorkerBackend, type EncoderPort, type EncoderRequest } from "./gifEncoderClient";

/** A worker that's busy: it takes requests and hasn't answered yet */
function busyWorker() {
  const sent: EncoderRequest["type"][] = [];
  let terminated = false;
  const port: EncoderPort = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => void sent.push(message.type),
    terminate: () => void (terminated = true),
  };
  return { port, sent, isTerminated: () => terminated };
}

const pixels = () => new Uint8ClampedArray(16);

describe("cancelling a GIF while the worker encodes", () => {
  test("stops the worker at once, and what waited on it is cancelled (not a broken worker)", async () => {
    const worker = busyWorker();
    const controller = new AbortController();
    const backend = createWorkerBackend(worker.port, controller.signal);
    const starting = backend.start(8, 2, new Uint8Array(16));
    expect(worker.isTerminated()).toBe(false);

    controller.abort();
    expect(worker.isTerminated()).toBe(true);
    const failure = await starting.catch((error: unknown) => error);
    expect(failure).not.toBeInstanceOf(EncoderWorkerError);
    expect(failure).toMatchObject({ name: "AbortError" });

    // And nothing more goes to it
    await expect(backend.addFrame(pixels(), 100).then(() => backend.finish())).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(worker.sent).toEqual(["start"]);
  });

  test("a GIF that finished or was closed is no longer cancelled", async () => {
    const worker = busyWorker();
    const controller = new AbortController();
    const backend = createWorkerBackend(worker.port, controller.signal);
    const starting = backend.start(8, 2, new Uint8Array(16));
    backend.close();
    controller.abort();
    await expect(starting).rejects.toBeInstanceOf(EncoderWorkerError);
  });
});
