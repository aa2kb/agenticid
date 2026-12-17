import type { ReactNode } from "react";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { ItemGroup } from "@/components/ui/item";

/**
 * The one surface for a list of rows: a framed, filled panel (as on Home) holding plain `Item`s.
 * Every list of rows in the app uses it, so Home, profiles, teams and org chart read the same.
 */
export function ItemPanel({ title, children, footer }: { title?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <Frame className="min-w-0">
      {title && (
        <FrameHeader>
          <FrameTitle>
            <h2>{title}</h2>
          </FrameTitle>
        </FrameHeader>
      )}
      <FramePanel>
        <ItemGroup>{children}</ItemGroup>
        {footer}
      </FramePanel>
    </Frame>
  );
}
