import { describe, expect, it } from "vitest";
import script from "../../public/theme-init.js?raw";

/** Runs the pre-paint script on a page whose storage answers with `read` and whose system theme is dark or not */
const run = (read: (key: string) => string | null, systemDark: boolean) => {
  const classes: string[] = [];
  const root = { classList: { add: (name: string) => classes.push(name) }, dataset: {} as Record<string, string> };
  const meta = { content: "" };
  new Function("localStorage", "window", "document", script)(
    { getItem: read },
    { matchMedia: () => ({ matches: systemDark }) },
    {
      documentElement: root,
      querySelector: () => ({ setAttribute: (_name: string, value: string) => (meta.content = value) }),
    }
  );
  return { dark: classes.includes("dark"), palette: root.dataset.palette, themeColor: meta.content };
};

const stored = (values: Record<string, string>) => (key: string) => values[key] ?? null;

describe("theme-init.js", () => {
  it("applies the saved theme and palette", () => {
    expect(run(stored({ theme: '"dark"', palette: '"walnut"' }), false)).toEqual({
      dark: true,
      palette: "walnut",
      themeColor: "#100e0b",
    });
    expect(run(stored({ theme: '"light"' }), true)).toEqual({ dark: false, palette: "emerald", themeColor: "#f4f4f4" });
  });

  it("follows the system theme when storage can't be read", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    expect(run(blocked, true)).toEqual({ dark: true, palette: "emerald", themeColor: "#0e0e0e" });
  });

  it("keeps a good value when the other one is damaged", () => {
    expect(run(stored({ theme: "dark", palette: '"walnut"' }), true)).toEqual({
      dark: true,
      palette: "walnut",
      themeColor: "#100e0b",
    });
    expect(run(stored({ theme: '"dark"', palette: "{oops" }), false)).toEqual({
      dark: true,
      palette: "emerald",
      themeColor: "#0e0e0e",
    });
  });
});
