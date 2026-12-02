export function requireElement<T extends Element>(
  selector: string,
  type: { new (): T },
  root: ParentNode = document,
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error("Missing or unexpected element " + selector);
  return element;
}
