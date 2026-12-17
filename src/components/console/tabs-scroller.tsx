import type { ReactNode } from "react";

/**
 * A tab bar that scrolls sideways when its tabs do not fit (Settings on a phone). The tab that holds keyboard focus is always scrolled fully into view,
 * so arrow keys and Enter never leave the selected tab half outside the bar. The panel stays below the bar.
 */
export function TabsScroller({ children }: { children: ReactNode }) {
  return (
    <div
      className="max-w-full overflow-x-auto"
      onFocus={(event) => event.target.scrollIntoView({ block: "nearest", inline: "nearest" })}
    >
      {children}
    </div>
  );
}
