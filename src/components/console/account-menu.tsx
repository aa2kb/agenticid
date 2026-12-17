import { Link } from "@void/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignOut } from "@/hooks/use-sign-out";
import { authClient } from "@/lib/auth-client";
import { SITE_URL } from "@/lib/brand";
import type { Console } from "@/lib/console/types";
import { ArrowLeftIcon } from "@/components/icons";
import { LogOutRightIcon as ExitRightIcon } from "@/components/icons";
import { UserIcon } from "@/components/icons";
import { useAppTheme, type Density, type Preference } from "@/components/console/app-theme";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();

type Account = NonNullable<Console["account"]>;

function Trigger({ image, fallback }: { image?: string; fallback: string }) {
  return (
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account" />}>
      <Avatar size="sm">
        {image && <AvatarImage src={image} alt="" />}
        <AvatarFallback>{fallback}</AvatarFallback>
      </Avatar>
    </DropdownMenuTrigger>
  );
}

const APPEARANCES: { value: Preference; label: string }[] = [
  { value: "system", label: "Match device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Appearance and density: kept in this browser, and the same choice as the website's theme switch. */
function ThemeChoices() {
  const { preference, density, setPreference, setDensity } = useAppTheme();
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={preference} onValueChange={(value) => setPreference(value as Preference)}>
          {APPEARANCES.map(({ value, label }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Density</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={density} onValueChange={(value) => setDensity(value as Density)}>
          <DropdownMenuRadioItem value="default">Comfortable</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="compact">Compact</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
    </>
  );
}

/** The signed-in person: who they are, Clerk's profile window, and sign out. */
function LiveMenu({ account }: { account: Account }) {
  const { imageUrl, manage } = authClient.useAccount();
  const signOut = useSignOut();
  return (
    <DropdownMenu>
      <Trigger image={imageUrl} fallback={initials(account.name)} />
      <DropdownMenuContent align="end" sideOffset={8} className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">{account.name}</span>
            <span className="truncate text-xs">{account.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={manage}>
            <UserIcon />
            Manage account
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void signOut()}>
            <ExitRightIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <ThemeChoices />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The public sample has nobody signed in: it only leads back to the website. */
function SampleMenu() {
  return (
    <DropdownMenu>
      <Trigger fallback="S" />
      <DropdownMenuContent align="end" sideOffset={8} className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sample data</DropdownMenuLabel>
          <DropdownMenuItem render={<Link href={SITE_URL} reloadDocument />}>
            <ArrowLeftIcon />
            Back to site
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <ThemeChoices />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AccountMenu({ console }: { console: Console }) {
  return console.mode === "live" && console.account ? <LiveMenu account={console.account} /> : <SampleMenu />;
}
