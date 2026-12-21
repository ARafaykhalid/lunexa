/**
 * Resolve a `render` prop before handing it to a primitive.
 *
 * An element a Server Component passes as a prop reaches a Client Component as
 * a lazy wrapper (`{ _init, _payload }`, no `type`). React renders it fine, but
 * the primitives inspect `render` (`isValidElement`, `cloneElement`), which the
 * wrapper fails. Its `_init(_payload)` is the element. Anything else, a function
 * or a plain element, comes back unchanged.
 */
export function resolveRenderProp<T>(render: T | undefined): T | undefined {
  if (render && typeof render === "object" && !("type" in render) && "_init" in render && "_payload" in render) {
    const lazy = render as unknown as { _init: (payload: unknown) => unknown; _payload: unknown };
    const resolved = lazy._init(lazy._payload);
    if (resolved && typeof resolved === "object" && "type" in resolved) return resolved as T;
  }
  return render;
}
