import type { ReactNode } from "react";
import { useRouter } from "./useRouter";

export function Link({
  to,
  className,
  children,
  onClick,
  ...rest
}: { to: string; className?: string; children: ReactNode } & Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>) {
  const { navigate } = useRouter();
  return (
    <a
      href={`#${to}`}
      className={className}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (
          !e.defaultPrevented &&
          e.button === 0 &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.shiftKey &&
          !e.altKey
        ) {
          e.preventDefault();
          navigate(to);
        }
      }}
    >
      {children}
    </a>
  );
}
