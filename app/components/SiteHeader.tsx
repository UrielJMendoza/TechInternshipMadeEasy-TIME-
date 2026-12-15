import { Icon } from "./Icon";

type SiteHeaderProps = {
  active?: "today" | "home" | "jobs" | "saved" | "autofill" | "alerts";
};

export function SiteHeader({ active }: SiteHeaderProps) {
  const links = [
    { href: "/today", label: "For you", id: "today", icon: "sun" },
    { href: "/jobs", label: "All jobs", id: "jobs", icon: "briefcase" },
    { href: "/saved", label: "My jobs", id: "saved", icon: "bookmark" },
    { href: "/autofill", label: "Autofill", id: "autofill", icon: "sparkle" },
    { href: "/alerts", label: "Job alerts", id: "alerts", icon: "bell" },
  ] as const;

  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="Timley home">
        Timley
      </a>
      <nav aria-label="Primary navigation">
        {links.map((link) => (
          <a
            className={active === link.id ? "active" : undefined}
            href={link.href}
            aria-current={active === link.id ? "page" : undefined}
            key={link.href}
          >
            <Icon name={link.icon} />{link.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
