import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AppTheme, useAppTheme, type Density, type Preference } from "@/components/console/app-theme";

/** The two review switches, kept in the address so a review link opens the same view. */
function Switches() {
  const { appearance, density, setPreference, setDensity } = useAppTheme();
  const keep = (key: string, value: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(window.history.state, "", url);
  };
  return (
    <Card size="sm" role="group" aria-label="Design preview" className="fixed right-3 bottom-3 z-50 flex-row items-center gap-2 py-1.5">
      <ToggleGroup
        variant="outline"
        size="sm"
        aria-label="Appearance"
        value={[appearance]}
        onValueChange={(next) => {
          const value = next[0] as Preference | undefined;
          if (!value) return;
          setPreference(value);
          keep("theme", value);
        }}
      >
        <ToggleGroupItem value="light">Light</ToggleGroupItem>
        <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup
        variant="outline"
        size="sm"
        aria-label="Density"
        value={[density]}
        onValueChange={(next) => {
          const value = next[0] as Density | undefined;
          if (!value) return;
          setDensity(value);
          keep("density", value);
        }}
      >
        <ToggleGroupItem value="default">Default</ToggleGroupItem>
        <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
      </ToggleGroup>
    </Card>
  );
}

/**
 * Wraps a signed-in screen in the Agentframe app theme (issue 140). The screen is the real one; only the theme and the
 * two review switches are added. Not linked from the app; production keeps its current theme until release.
 */
export function PreviewFrame({ children }: { children: ReactNode }) {
  return (
    <AppTheme>
      {children}
      <Switches />
    </AppTheme>
  );
}
