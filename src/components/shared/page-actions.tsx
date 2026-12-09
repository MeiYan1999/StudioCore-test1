import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Header actions: one primary action, up to one outlined action, and a "Thêm"
 * dropdown for the rest (exports, print, related links).
 */
export function PageActions({
  primary,
  secondary,
  more,
  moreLabel = "Thêm",
}: {
  primary?: React.ReactNode;
  secondary?: React.ReactNode;
  /** DropdownMenuItem elements. */
  more?: React.ReactNode;
  moreLabel?: string;
}) {
  return (
    <>
      {more ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              {moreLabel}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">{more}</DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {secondary}
      {primary}
    </>
  );
}
