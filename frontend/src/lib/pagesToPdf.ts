// Shared "Print / Download PDF" for the document previews (PR / OBR / DV / PO).
//
// Renders each `.print-page` with html2canvas into a PDF, then downloads it or
// sends it straight to the print dialog. Pages are embedded as JPEG: jsPDF's
// PNG path re-compresses every pixel in JavaScript and took seconds per page.

import html2canvas from "html2canvas"
import { jsPDF } from "jspdf"
import { inlineCaptureColors } from "./captureColors"

export type PdfMode = "download" | "print"

const COLOR_FN_RE = /\b(?:oklch|oklab|lab|lch|color)\([^()]*\)/gi
const HAS_COLOR_FN_RE = /\b(?:oklch|oklab|lab|lch|color)\(/i

/** Finds the pages to print inside a preview root. */
export function findPrintPages(root: HTMLElement, opts: { single?: boolean; loose?: boolean } = {}): HTMLElement[] {
  let pages = Array.from(root.querySelectorAll<HTMLElement>(".print-page"))
  if (pages.length === 0 && root.classList.contains("print-page")) pages = [root]
  if (pages.length === 0 && opts.loose) {
    pages = [root.querySelector<HTMLElement>(".print-area") || (root.firstElementChild as HTMLElement | null) || root]
  }
  return opts.single ? pages.slice(0, 1) : pages
}

function cleanClone(clonedDoc: Document, clonedEl: HTMLElement) {
  inlineCaptureColors(clonedDoc, clonedEl)
  // html2canvas 1.x throws on modern colour functions it finds in stylesheets.
  clonedDoc.querySelectorAll("style").forEach((s) => {
    const css = s.textContent
    if (css && HAS_COLOR_FN_RE.test(css)) s.textContent = css.replace(COLOR_FN_RE, "#000000")
  })
  clonedDoc.querySelectorAll<HTMLElement>("[style]").forEach((el) => {
    const styleAttr = el.getAttribute("style")
    if (styleAttr && HAS_COLOR_FN_RE.test(styleAttr)) el.setAttribute("style", styleAttr.replace(COLOR_FN_RE, "#000000"))
  })
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60 * 1000)
}

/** Prints the PDF from a hidden frame: the print dialog opens on this page. */
function printBlob(blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const frame = document.createElement("iframe")
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"
    const cleanup = () => {
      frame.remove()
      URL.revokeObjectURL(url)
    }
    frame.onload = () => {
      // Give the built-in PDF viewer a moment to render before printing.
      setTimeout(() => {
        try {
          frame.contentWindow?.focus()
          frame.contentWindow?.print()
          // Remove the frame well after the dialog is closed.
          setTimeout(cleanup, 60 * 1000)
          resolve()
        } catch (err) {
          cleanup()
          reject(err)
        }
      }, 300)
    }
    frame.src = url
    document.body.appendChild(frame)
  })
}

/**
 * Builds a PDF of the given pages, then downloads it or opens the print dialog.
 * `getPages` is called once the busy state has painted.
 */
export async function exportPagesAsPdf(
  getPages: () => HTMLElement[],
  mode: PdfMode,
  label = "Document",
): Promise<void> {
  try {
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))

    const pages = getPages()
    if (pages.length === 0) throw new Error("Nothing to print.")

    if (document.fonts?.ready) await document.fonts.ready

    const pdfDoc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true })
    const pageW = pdfDoc.internal.pageSize.getWidth()
    const pageH = pdfDoc.internal.pageSize.getHeight()

    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        allowTaint: false,
        logging: false,
        imageTimeout: 8000,
        width: 816,
        height: 1056,
        windowWidth: 816,
        windowHeight: 1056,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
        onclone: cleanClone,
      })
      if (i > 0) pdfDoc.addPage("letter", "portrait")
      pdfDoc.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, pageW, pageH, undefined, "FAST")
    }

    const blob = pdfDoc.output("blob")
    if (mode === "print") {
      await printBlob(blob)
    } else {
      const safe = label.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "document"
      saveBlob(blob, `${safe}.pdf`)
    }
  } catch (err) {
    console.error(`Failed to ${mode} ${label}`, err)
    window.alert(
      mode === "print" ? "Could not print the document. Please try again." : "Could not download the PDF. Please try again.",
    )
  }
}
