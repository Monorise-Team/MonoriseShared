import { cloneElement, isValidElement, type ReactNode } from "react";
import { Kbd } from "../components/Kbd.js";

/** Treść pozycji menu: ikona, tekst i skrót. Z `asChild` trafia do środka podanego elementu, np. linku. */
export function menuItemContent(item: {
  asChild: boolean | undefined;
  icon: ReactNode;
  shortcut: ReactNode;
  children: ReactNode;
}): ReactNode {
  const element = item.asChild && isValidElement<{ children?: ReactNode }>(item.children) ? item.children : null;
  const content = (
    <>
      {item.icon}
      <span className="flex-1 truncate">{element ? element.props.children : item.children}</span>
      {item.shortcut ? <Kbd>{item.shortcut}</Kbd> : null}
    </>
  );
  return element ? cloneElement(element, undefined, content) : content;
}
