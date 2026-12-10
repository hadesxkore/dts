import { Download, Loader2, Printer } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { PdfMode } from "@/lib/pagesToPdf"

/** Printer icon that opens a menu: Print, or Download as PDF. */
export default function PdfActionsButton({
  busy,
  onSelect,
}: {
  busy: boolean
  onSelect: (mode: PdfMode) => void
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={busy}
          className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-card shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none disabled:opacity-50"
          title={busy ? "Preparing…" : "Print or download PDF"}
          aria-label="Print or download PDF"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[1000] min-w-44">
        <DropdownMenuItem onSelect={() => onSelect("print")}>
          <Printer className="size-4" />
          Print
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onSelect("download")}>
          <Download className="size-4" />
          Download PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
