import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

/**
 * Runs a hook with its effects, which server rendering (the other tests'
 * way) doesn't do. There is no DOM in these tests: the hook's component
 * renders nothing, so React only needs a container it can attach its event
 * listeners to.
 */
export const mountHook = <Props, Result>(
  useHook: (props: Props) => Result,
  initialProps: Props,
  wrapper?: (children: ReactNode) => ReactNode
) => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const listeners = { addEventListener: () => {}, removeEventListener: () => {} };
  // React reads window.event when it schedules an update
  if (typeof window === "undefined") (globalThis as { window?: unknown }).window = { ...listeners };
  const container = {
    nodeType: 1,
    tagName: "DIV",
    ...listeners,
    ownerDocument: { ...listeners, defaultView: { HTMLIFrameElement: class {} } },
  };
  const root = createRoot(container as unknown as Element);
  const result = { current: undefined as Result };
  const Harness = ({ props }: { props: Props }) => {
    result.current = useHook(props);
    return null;
  };
  const render = (props: Props) => {
    const harness = createElement(Harness, { props });
    act(() => root.render(wrapper ? wrapper(harness) : harness));
  };
  render(initialProps);
  return {
    result,
    rerender: render,
    unmount: () => act(() => root.unmount()),
  };
};
