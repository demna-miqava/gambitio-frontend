import { describe, expect, it } from "vitest";
import { userStore } from "./userStorage";

const INDEX = "gambitio:u:user_a:index:analysis";

/** In-memory Storage that is full for the keys `refuses` says (QuotaExceededError) */
class FullStorage implements Storage {
  private items = new Map<string, string>();
  refuses: (key: string) => boolean = () => false;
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
    if (this.refuses(key)) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    this.items.set(key, String(value));
  }
  keys() {
    return [...this.items.keys()];
  }
}

const setup = (maxEntries = 3) => {
  const storage = new FullStorage();
  const store = userStore("analysis", { maxEntries, getStorage: () => storage, getAccount: () => "user_a" });
  const index = () => JSON.parse(storage.getItem(INDEX) ?? "[]") as string[];
  return { storage, store, index };
};

describe("userStore with storage that is full", () => {
  it("doesn't list an entry it couldn't write", () => {
    const { storage, store, index } = setup();
    store.set("one", "1");
    store.set("two", "2");

    storage.refuses = (key) => key.endsWith(":big");
    expect(() => store.set("big", "x".repeat(100))).not.toThrow();
    expect(store.get("big")).toBeNull();
    expect(index()).toEqual(["one", "two"]);
  });

  it("doesn't let entries that were never written push the real ones out", () => {
    const { storage, store, index } = setup(3);
    store.set("one", "1");
    store.set("two", "2");
    storage.refuses = (key) => key.includes(":big");
    for (let i = 0; i < 5; i++) store.set(`big${i}`, "x");
    storage.refuses = () => false;

    store.set("three", "3");
    expect(index()).toEqual(["one", "two", "three"]);
    expect(store.get("one")).toBe("1");
    expect(store.get("two")).toBe("2");
  });

  it("keeps the earlier value of an entry whose new one couldn't be written", () => {
    const { storage, store, index } = setup();
    store.set("one", "old");
    store.set("two", "2");
    storage.refuses = (key) => key.endsWith(":one");
    store.set("one", "new");
    expect(store.get("one")).toBe("old");
    expect(index()).toEqual(["one", "two"]);
  });

  it("still makes room, and says so in the index, when the new entry doesn't fit", () => {
    const { storage, store, index } = setup(2);
    store.set("one", "1");
    store.set("two", "2");
    storage.refuses = (key) => key.endsWith(":big");
    store.set("big", "x");
    expect(index()).toEqual(["two"]);
    expect(storage.keys().sort()).toEqual(["gambitio:u:user_a:analysis:two", INDEX]);
  });

  it("keeps every stored entry listed when the index can't be written", () => {
    const { storage, store, index } = setup();
    store.set("one", "1");
    storage.refuses = (key) => key === INDEX;
    store.set("two", "2");
    storage.refuses = () => false;
    // Not kept: an entry outside the index would never be dropped again
    expect(store.get("two")).toBeNull();
    expect(index()).toEqual(["one"]);
    expect(store.get("one")).toBe("1");
  });
});
