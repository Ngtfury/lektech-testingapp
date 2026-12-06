import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  className,
  showTagline = false,
}: {
  className?: string;
  showTagline?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
        <ShieldCheck className="h-4.5 w-4.5" />
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold tracking-tight leading-none">
          LekTech Internships
        </span>
        {showTagline && (
          <span className="text-[11px] text-muted-foreground mt-0.5">
            Secure assessments. Confident results.
          </span>
        )}
      </div>
    </div>
  );
}
