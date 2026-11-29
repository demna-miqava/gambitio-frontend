import { act, createElement, type FunctionComponent, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";

const noop = () => {};

/** A node of the stand-in page: it keeps its children and text, nothing else */
interface FakeNode {
  nodeType: number;
  parentNode: FakeNode | null;
  childNodes: FakeNode[];
  [key: string]: unknown;
}

const HTML = "http://www.w3.org/1999/xhtml";

/**
 * As little of a page as react-dom needs to mount a tree (the tests run in
 * node, without a DOM): elements can be created, attached and removed, and
 * that is all. Nothing is laid out, and no event reaches a handler.
 */
const fakeDocument = () => {
  const node = (nodeType: number, extra: Record<string, unknown>): FakeNode => {
    const self: FakeNode = {
      nodeType,
      parentNode: null,
      childNodes: [],
      get firstChild() {
        return self.childNodes[0] ?? null;
      },
      get lastChild() {
        return self.childNodes.at(-1) ?? null;
      },
      appendChild(child: FakeNode) {
        child.parentNode?.childNodes.splice(child.parentNode.childNodes.indexOf(child), 1);
        child.parentNode = self;
        self.childNodes.push(child);
        return child;
      },
      insertBefore(child: FakeNode, before: FakeNode) {
        child.parentNode?.childNodes.splice(child.parentNode.childNodes.indexOf(child), 1);
        child.parentNode = self;
        self.childNodes.splice(self.childNodes.indexOf(before), 0, child);
        return child;
      },
      removeChild(child: FakeNode) {
        self.childNodes.splice(self.childNodes.indexOf(child), 1);
        child.parentNode = null;
        return child;
      },
      addEventListener: noop,
      removeEventListener: noop,
      ...extra,
    };
    return self;
  };
  const doc = node(9, { activeElement: null });
  const element = (tag: string, namespaceURI = HTML) =>
    node(1, {
      tagName: tag.toUpperCase(),
      nodeName: tag.toUpperCase(),
      namespaceURI,
      ownerDocument: doc,
      style: { setProperty: noop },
      setAttribute: noop,
      removeAttribute: noop,
      setAttributeNS: noop,
      hasAttribute: () => false,
      textContent: "",
    });
  doc.createElement = (tag: string) => element(tag);
  doc.createElementNS = (namespaceURI: string, tag: string) => element(tag, namespaceURI);
  doc.createTextNode = (text: string) => node(3, { nodeValue: text, ownerDocument: doc });
  doc.defaultView = { document: doc, HTMLIFrameElement: class {} };
  doc.body = element("body");
  return { container: element("div") };
};

export interface Mounted {
  rerender: (tree: ReactElement) => Promise<void>;
  unmount: () => Promise<void>;
}

/**
 * Mounts a tree on react-dom's client renderer over a stand-in page, so that
 * effects run and state changes render again (the server renderer the other
 * tests use does neither). What a component drew can't be read back: tests
 * read what its hooks returned or called. Stubs `window`: undo with
 * vi.unstubAllGlobals(). Wrap anything that sets state in `act` from "react".
 */
export const mountTree = async (tree: ReactElement): Promise<Mounted> => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  if (typeof window === "undefined") {
    vi.stubGlobal("window", { addEventListener: noop, removeEventListener: noop });
  }
  const root = createRoot(fakeDocument().container as unknown as Element);
  const rerender = (next: ReactElement) => act(async () => root.render(next));
  await rerender(tree);
  return { rerender, unmount: () => act(async () => root.unmount()) };
};

export interface MountedHook<Props, Result> {
  /** What the hook returned on its latest render */
  current: Result;
  rerender: (props: Props) => Promise<void>;
  unmount: () => Promise<void>;
}

/** Mounts a hook (see mountTree), optionally inside `wrapper` (its providers). */
export const mountHook = async <Props, Result>(
  useHook: (props: Props) => Result,
  initialProps: Props,
  wrapper?: FunctionComponent<{ children: ReactNode }>
): Promise<MountedHook<Props, Result>> => {
  const mounted = {} as MountedHook<Props, Result>;
  const Harness = ({ hookProps }: { hookProps: Props }) => {
    mounted.current = useHook(hookProps);
    return null;
  };
  const tree = (hookProps: Props) => {
    const harness = createElement(Harness, { hookProps });
    return wrapper ? createElement(wrapper, null, harness) : harness;
  };
  const { rerender, unmount } = await mountTree(tree(initialProps));
  mounted.rerender = (props) => rerender(tree(props));
  mounted.unmount = unmount;
  return mounted;
};
