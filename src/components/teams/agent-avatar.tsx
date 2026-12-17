import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useState } from "react";
import { useAvatarHover } from "@/hooks/use-avatar-hover";
import { avatarSrc, type Avatar as Look } from "@/lib/agent/avatar";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

/**
 * An agent's picture: the saved look as the stock Avatar image, the initials while it loads. It is completely still until a mouse is over it;
 * then its own short reaction plays on top (see use-avatar-hover). A finger or a request for less motion leaves it still.
 */
export function AgentAvatar({ name, look, size, className }: { name: string; look: Look; size?: "default" | "sm" | "lg"; className?: string }) {
  const hover = useAvatarHover(look, "square", name || avatarSrc(look));
  // The reaction picture covers the still one once it has loaded; until then the still picture stays.
  const [covered, setCovered] = useState("");
  return (
    <Avatar size={size} className={className} {...hover.handlers}>
      <AvatarImage src={hover.still} alt="" className={covered === hover.still ? "opacity-0" : undefined} />
      <AvatarFallback>{initials(name)}</AvatarFallback>
      {hover.awake && <AvatarImage src={hover.src} alt="" keepMounted className="absolute inset-0" onLoadingStatusChange={(status) => status === "loaded" && setCovered(hover.still)} />}
    </Avatar>
  );
}
