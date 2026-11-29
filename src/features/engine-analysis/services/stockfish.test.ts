import { afterEach, describe, expect, test, vi } from "vitest";
import { StockfishService } from "./stockfish";
import { StockfishParser } from "./stockfishParser";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

/** Canned "go" output, replayed asynchronously like the real worker. */
let searchOutput: string[] = [];

class FakeStockfishWorker {
  static last: FakeStockfishWorker | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  received: string[] = [];
  /** When false, "go" gets no answer (a search that's still running) */
  answerSearches = true;
  terminated = false;

  constructor() {
    FakeStockfishWorker.last = this;
  }

  private emit(lines: string[]) {
    setTimeout(() => {
      if (this.terminated) return;
      for (const line of lines) this.onmessage?.({ data: line });
    }, 0);
  }

  postMessage(message: string) {
    this.received.push(message);
    if (message === "uci") this.emit(["id name Fake", "uciok"]);
    else if (message === "isready") this.emit(["readyok"]);
    else if (message.startsWith("go") && this.answerSearches) this.emit(searchOutput);
  }

  terminate() {
    this.terminated = true;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("StockfishService.analyzeMultiPv", () => {
  test("returns the deepest lines when movetime ends the search before the target depth", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    // A slow device (phone): depth 18 requested, time runs out at depth 14
    searchOutput = [
      "info depth 13 seldepth 17 multipv 1 score cp 30 nodes 900 pv e2e4 e7e5",
      "info depth 13 seldepth 16 multipv 2 score cp 22 nodes 900 pv d2d4 d7d5",
      "info depth 14 seldepth 18 multipv 1 score cp 41 lowerbound nodes 1200 pv e2e4",
      "info depth 14 seldepth 19 multipv 1 score cp 35 nodes 1500 pv e2e4 c7c5",
      "info depth 14 seldepth 18 multipv 2 score cp 20 nodes 1500 pv d2d4 g8f6",
      "bestmove e2e4 ponder c7c5",
    ];
    const engine = new StockfishService();
    await engine.init({ depth: 18, moveTime: 2000 });

    const result = await engine.analyzeMultiPv(START, 2);

    expect(result.depth).toBe(14);
    expect(result.lines).toEqual([
      { depth: 14, multipv: 1, score: 35, mate: undefined, pv: ["e2e4", "c7c5"] },
      { depth: 14, multipv: 2, score: 20, mate: undefined, pv: ["d2d4", "g8f6"] },
    ]);
    engine.destroy();
  });

  test("reports scores from white's view when black is to move", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    searchOutput = ["info depth 10 multipv 1 score cp -40 pv c7c5", "bestmove c7c5"];
    const engine = new StockfishService();
    await engine.init({ depth: 18, moveTime: 2000 });

    const result = await engine.analyzeMultiPv(AFTER_E4, 1);

    expect(result.lines[0]).toMatchObject({ depth: 10, score: 40, pv: ["c7c5"] });
    engine.destroy();
  });
});

describe("StockfishService failures and superseded searches", () => {
  const tick = () => new Promise((r) => setTimeout(r, 5));

  test("a worker crash after start-up fails the running search, and the next one starts a new worker", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    searchOutput = ["info depth 10 multipv 1 score cp 20 pv e2e4", "bestmove e2e4"];
    const engine = new StockfishService();
    await engine.init({ depth: 18, moveTime: 2000 });
    const worker = FakeStockfishWorker.last!;
    worker.answerSearches = false;

    const running = engine.analyzeMultiPv(START, 1);
    await tick(); // searching
    const queued = engine.analyzeMultiPv(AFTER_E4, 1);
    worker.onerror?.({ message: "wasm out of memory" });

    await expect(running).rejects.toThrow("wasm out of memory");
    expect((await queued).depth).toBe(10);
    const restarted = FakeStockfishWorker.last!;
    expect(restarted).not.toBe(worker);
    expect(worker.terminated).toBe(true);
    expect(restarted.received).toContain(`position fen ${AFTER_E4}`);

    expect((await engine.analyzeMultiPv(START, 1)).depth).toBe(10);
    expect(FakeStockfishWorker.last).toBe(restarted);
    engine.destroy();
  });

  test("a worker that crashed while starting can be started again", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    const engine = new StockfishService();
    const starting = engine.init({ depth: 18, moveTime: 2000 });
    const worker = FakeStockfishWorker.last!;
    worker.onerror?.({ message: "failed to load" });
    await expect(starting).rejects.toThrow("failed to load");
    expect(worker.terminated).toBe(true);

    await engine.init();
    expect(FakeStockfishWorker.last).not.toBe(worker);
    engine.destroy();
  });

  test("destroy settles a search that's still running", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    const engine = new StockfishService();
    await engine.init({ depth: 18, moveTime: 2000 });
    FakeStockfishWorker.last!.answerSearches = false;

    const running = engine.analyzeMultiPv(START, 1);
    await tick();
    engine.destroy();

    await expect(running).rejects.toThrow();
  });

  test("a search superseded while the engine gets ready never starts", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    searchOutput = ["info depth 10 multipv 1 score cp 20 pv e2e4", "bestmove e2e4"];
    const engine = new StockfishService();
    await engine.init({ depth: 18, moveTime: 2000 });
    const worker = FakeStockfishWorker.last!;

    const first = engine.analyzeMultiPv(START, 1);
    const second = engine.analyzeMultiPv(AFTER_E4, 1);

    expect(await first).toEqual({ lines: [], depth: 0 });
    expect((await second).depth).toBe(10);
    expect(worker.received.filter((m) => m.startsWith("position"))).toEqual([`position fen ${AFTER_E4}`]);
    engine.destroy();
  });

  test("sends only the search limits that are set, and one isready per search", async () => {
    vi.stubGlobal("Worker", FakeStockfishWorker);
    searchOutput = ["bestmove e2e4"];
    const engine = new StockfishService();
    await engine.init({ depth: undefined, moveTime: 1500 });
    const worker = FakeStockfishWorker.last!;
    expect(worker.received).not.toContain("isready");

    await engine.analyzeMultiPv(START, 1);

    expect(worker.received.filter((m) => m.startsWith("go"))).toEqual(["go movetime 1500"]);
    expect(worker.received.filter((m) => m === "isready")).toHaveLength(1);
    engine.destroy();
  });
});

describe("StockfishParser.parseInfo", () => {
  const parser = new StockfishParser();

  test("parses a scored line at any depth", () => {
    expect(parser.parseInfo("info depth 7 seldepth 9 multipv 2 score cp -12 nodes 50 pv g1f3 d7d5")).toEqual({
      depth: 7,
      multipv: 2,
      score: -12,
      pv: ["g1f3", "d7d5"],
    });
  });

  test("turns mate scores into a large score plus the mate count", () => {
    expect(parser.parseInfo("info depth 5 multipv 1 score mate -2 pv h7h8")).toMatchObject({
      mate: -2,
      score: -100000,
    });
  });

  test("ignores provisional bound scores and lines without a score or pv", () => {
    expect(parser.parseInfo("info depth 9 multipv 1 score cp 80 upperbound pv a2a3")).toBeNull();
    expect(parser.parseInfo("info depth 9 multipv 1 score cp 80 lowerbound pv a2a3")).toBeNull();
    expect(parser.parseInfo("info depth 3 currmove e2e4 currmovenumber 1")).toBeNull();
    expect(parser.parseInfo("info string NNUE evaluation using nn.bin")).toBeNull();
    expect(parser.parseInfo("bestmove e2e4")).toBeNull();
  });
});
