import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The phone sheet's content as plain markup (closed, it renders nothing)
vi.mock("@/components/ui/sheet", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    Sheet: Pass,
    SheetContent: Pass,
    SheetDescription: Pass,
    SheetFooter: Pass,
    SheetHeader: Pass,
    SheetTitle: Pass,
    SheetTrigger: Pass,
  };
});

import { HistoryFilters } from "./HistoryFilters";

const render = () =>
  renderToStaticMarkup(<HistoryFilters filters={{}} activeCount={0} onChange={() => {}} onClear={() => {}} />);

describe("HistoryFilters opponent field", () => {
  it("has one label in each layout", () => {
    const html = render();
    for (const id of ["history-row-opponent", "history-stack-opponent"]) {
      expect(html.match(new RegExp(`<label[^>]*for="${id}"`, "g"))).toHaveLength(1);
      expect(html).toContain(`id="${id}"`);
    }
    // The phone sheet's is the one on screen: it mustn't be hidden from screen readers
    expect(html).not.toMatch(/<label[^>]*aria-hidden="true"[^>]*for="history-stack-opponent"/);
  });
});
