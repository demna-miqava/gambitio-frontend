import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TableSetupForm } from "./TableSetupForm";

const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <TableSetupForm myId={1} myName="annie" onStart={() => {}} />
    </QueryClientProvider>
  );

/** The preset buttons: everything inside the group named "Time control presets" */
const presets = () => {
  const markup = html();
  const start = markup.indexOf('aria-label="Time control presets"');
  const group = markup.slice(markup.lastIndexOf("<", start), markup.indexOf("</div>", start));
  return { group, radios: group.match(/<button[^>]*role="radio"[^>]*>/g) ?? [] };
};

describe("TableSetupForm time control presets", () => {
  it("is a radio group with the time in the fields checked", () => {
    const { group, radios } = presets();
    expect(group).toContain('role="radiogroup"');
    expect(radios).toHaveLength(8);
    const checked = radios.filter((radio) => radio.includes('aria-checked="true"'));
    expect(checked).toHaveLength(1);
    // 5+3 is what the form starts with
    expect(group).toMatch(/aria-checked="true"[^>]*>5\+3</);
  });

  it("is one Tab stop: the presets are reached with the arrow keys", () => {
    const { radios } = presets();
    for (const radio of radios) expect(radio).toContain('tabindex="-1"');
  });
});
