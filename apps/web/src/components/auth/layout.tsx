import { cn } from "@/lib/cn";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";

type AuthLayoutProps = {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  /** Decorative panel shown beside the form on large screens. */
  aside?: React.ReactNode;
};

export function AuthLayout({
  children,
  title,
  subtitle,
  aside,
}: AuthLayoutProps) {
  return (
    <div
      className={cn(
        "h-svh w-full bg-background",
        aside ? "grid lg:grid-cols-2" : "flex",
      )}
    >
      <div className="flex min-h-0 w-full flex-col items-center overflow-y-auto px-4 py-6 sm:py-10">
        <div className="w-full max-w-sm space-y-4 my-auto">
          <div className="mx-auto flex w-full items-center justify-center gap-2">
            <img
              src="/logo-inbio.png"
              alt=""
              className="h-18 w-18 object-contain"
            />
            <span className="text-3xl font-medium tracking-tight text-foreground">
              Inbioprojects
            </span>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">{title}</CardTitle>
              {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
            </CardHeader>
            <CardContent className="pt-0">{children}</CardContent>
          </Card>
        </div>
      </div>
      {aside ? (
        <aside
          aria-hidden="true"
          className="hidden min-h-0 items-center justify-center overflow-hidden border-l border-border bg-[radial-gradient(ellipse_at_50%_45%,color-mix(in_srgb,var(--primary)_10%,transparent),transparent_70%)] bg-sidebar p-8 lg:flex"
        >
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
