import logoPhoto from "@/assets/logo.jpg";
import logoInk from "@/assets/logo-ink.png";
import logoLight from "@/assets/logo-light.png";
import type { LogoStyle } from "@/lib/documents";
import { cn } from "@/lib/utils";

/** The school logo ships inside the app bundle, so it loads on any host. */
export const LOGO_URLS = { badge: logoPhoto, ink: logoInk, light: logoLight } as const;

const ALT = "Burka Harbu Special Secondary School emblem";

export function Emblem({
  variant = "badge",
  className,
}: {
  variant?: "badge" | "light" | "ink";
  className?: string;
}) {
  if (variant === "badge") {
    return <img src={LOGO_URLS.badge} alt={ALT} className={cn("rounded-full object-cover ring-1 ring-gold/50", className)} />;
  }
  return <img src={variant === "light" ? LOGO_URLS.light : LOGO_URLS.ink} alt={ALT} className={className} />;
}

/** The logo as printed on papers: the round badge with its navy background, or the mark alone. */
export function PaperLogo({ logo = "badge", className }: { logo?: LogoStyle | undefined; className?: string }) {
  return logo === "plain"
    ? <img src={LOGO_URLS.ink} alt={ALT} className={className} />
    : <img src={LOGO_URLS.badge} alt={ALT} className={cn("rounded-full object-cover", className)} />;
}
