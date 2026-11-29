import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountHook } from "@/hooks/testing/mountHook";
import { ChessSoundProvider, useChessSound } from "./ChessSoundContext";

vi.mock("@/features/settings/SettingsContext", () => ({
  useSettings: () => ({ settings: { soundsEnabled: true } }),
}));

/** An <audio> element that records what was asked of it */
class FakeAudio {
  static made: FakeAudio[] = [];
  volume = 1;
  currentTime = 0;
  plays = 0;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeAudio.made.push(this);
  }
  play() {
    this.plays++;
    return Promise.resolve();
  }
}

const mount = () =>
  mountHook(useChessSound, undefined, (children: ReactNode) => <ChessSoundProvider>{children}</ChessSoundProvider>);

const stubPage = () => {
  FakeAudio.made = [];
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sounds in a browser without Web Audio", () => {
  it("plays each sound from its <audio> element, at the usual volume", () => {
    stubPage();
    vi.stubGlobal("AudioContext", undefined);
    const sounds = mount();
    act(() => sounds.result.current.playSound("capture"));
    const capture = FakeAudio.made.find((audio) => audio.url === "/sounds/capture.mp3")!;
    expect(capture.plays).toBe(1);
    expect(capture.volume).toBe(0.5);
    expect(FakeAudio.made.filter((audio) => audio.plays > 0)).toEqual([capture]);
    sounds.unmount();
  });
});

describe("sounds still loading when the provider goes", () => {
  it("doesn't decode them or make <audio> elements for the closed player", async () => {
    stubPage();
    const decode = vi.fn(() => Promise.reject(new Error("closed")));
    class FakeContext {
      state = "running";
      destination = {};
      createGain = () => ({ gain: { value: 1 }, connect: () => {} });
      decodeAudioData = decode;
      close = () => Promise.resolve();
    }
    vi.stubGlobal("AudioContext", FakeContext);
    let arrive!: () => void;
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    vi.stubGlobal("fetch", () => arrived.then(() => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const sounds = mount();
    sounds.unmount();
    arrive();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(decode).not.toHaveBeenCalled();
    expect(FakeAudio.made).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});
