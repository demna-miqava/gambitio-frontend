import { expect, it, vi } from "vitest";
import { ReviewEngine, type EngineWorker } from "./reviewEngine";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

it("starts no worker for a position asked for after the engine was stopped", async () => {
  const createWorker = vi.fn(
    (): EngineWorker => ({ postMessage: () => {}, terminate: () => {}, onmessage: null, onerror: null })
  );
  const engine = new ReviewEngine(createWorker);
  engine.terminate();

  await expect(engine.evaluate(START)).rejects.toMatchObject({ name: "AbortError" });
  expect(createWorker).not.toHaveBeenCalled();
});
