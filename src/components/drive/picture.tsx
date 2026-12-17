/**
 * An image from Drive. The UI guard bans hand-built image tags; the stock Base UI Avatar primitive is the supported way to show one,
 * with the load/failure states it reports (the fallback shows until it loads, and when it cannot). Used unrounded and uncropped.
 */
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import type { ReactNode } from "react";

type Props = { src: string; alt: string; fallback: ReactNode; className?: string; imageClassName?: string };

export function Picture({ src, alt, fallback, className, imageClassName }: Props) {
  return (
    <AvatarPrimitive.Root className={className ?? "flex size-full items-center justify-center"}>
      <AvatarPrimitive.Image src={src} alt={alt} loading="lazy" className={imageClassName ?? "max-h-full max-w-full object-contain"} />
      <AvatarPrimitive.Fallback className="flex size-full items-center justify-center text-muted-foreground">{fallback}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
