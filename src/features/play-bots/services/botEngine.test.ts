import { afterEach, describe, expect, it, vi } from "vitest";
import { BotEngine } from "./botEngine";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Stands in for the Stockfish worker; a test sends each of the engine's lines itself */
class FakeWorker {
  static last: FakeWorker;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: unknown = null;
  onmessageerror: unknown = null;
  received: string[] = [];

  constructor() {
    FakeWorker.last = this;
  }

  postMessage(message: string) {
    this.received.push(message);
  }

  terminate() {}

  /** The engine's next line, and time for whoever waited on it */
  async says(line: string) {
    this.onmessage?.({ data: line });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a bot's engine being set up for a game", () => {
  it("is asked for a move only once the set-up is done, however early the move was asked for", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const engine = new BotEngine();
    const worker = FakeWorker.last;
    void engine.newGame(1500);
    const move = engine.bestMove(START, 1500);

    await worker.says("uciok");
    expect(worker.received).toEqual([
      "uci",
      "setoption name UCI_LimitStrength value true",
      "setoption name UCI_Elo value 1500",
      "ucinewgame",
      "isready",
    ]);

    await worker.says("readyok");
    expect(worker.received.slice(5)).toEqual([`position fen ${START}`, "go movetime 800"]);

    await worker.says("bestmove e2e4 ponder e7e5");
    expect(await move).toBe("e2e4");
    engine.destroy();
  });

  it("searches without a set-up when none was asked for", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const engine = new BotEngine();
    const worker = FakeWorker.last;
    const move = engine.bestMove(START, 1500);
    await worker.says("uciok");
    expect(worker.received).toEqual(["uci", `position fen ${START}`, "go movetime 800"]);
    await worker.says("bestmove d2d4");
    expect(await move).toBe("d2d4");
    engine.destroy();
  });

  it("fails a search asked for during a set-up that the engine never finished", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const engine = new BotEngine();
    const setUp = engine.newGame(1500);
    const move = engine.bestMove(START, 1500);
    engine.destroy();
    await expect(setUp).rejects.toThrow("Stockfish stopped");
    await expect(move).rejects.toThrow("Stockfish stopped");
  });
});
