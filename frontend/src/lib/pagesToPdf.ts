// Shared "Print / Download PDF" for the document previews (PR / OBR / DV / PO).
//
// Renders each `.print-page` with html2canvas into a PDF, then downloads it or
// sends it straight to the print dialog. Pages are embedded as JPEG: jsPDF's
// PNG path re-compresses every pixel in JavaScript and took seconds per page.

import html2canvas from "html2canvas"
import { jsPDF } from "jspdf"
import { inlineCaptureColors, replaceColorFunctions } from "./captureColors"

export type PdfMode = "download" | "print"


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
  // html2canvas 1.x throws on modern colour functions; convert any left in
  // <style> tags and inline style attributes too.
  clonedDoc.querySelectorAll("style").forEach((s) => {
    const css = s.textContent
    if (css) {
      const next = replaceColorFunctions(css)
      if (next !== css) s.textContent = next
    }
  })
  clonedDoc.querySelectorAll<HTMLElement>("[style]").forEach((el) => {
    const styleAttr = el.getAttribute("style")
    if (styleAttr) {
      const next = replaceColorFunctions(styleAttr)
      if (next !== styleAttr) el.setAttribute("style", next)
    }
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
      // Keep spaces, commas and periods; drop only characters Windows forbids.
      const safe =
        label
          // eslint-disable-next-line no-control-regex
          .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .replace(/[. ]+$/, "") || "document"
      saveBlob(blob, `${safe}.pdf`)
    }
  } catch (err) {
    console.error(`Failed to ${mode} ${label}`, err)
    window.alert(
      mode === "print" ? "Could not print the document. Please try again." : "Could not download the PDF. Please try again.",
    )
  }
}

function toYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The date the PR/OBR was made: createdAt, else the tracking no. (YYYYMMDD-…), else a YYYY/MM/DD timestamp. */
function documentDate(info: { createdAt?: string; trackingNo?: string; timestamp?: string }): string {
  if (info.createdAt) {
    const d = new Date(info.createdAt)
    if (!Number.isNaN(d.getTime())) return toYmd(d)
  }
  const fromTracking = String(info.trackingNo || "").match(/^(\d{4})(\d{2})(\d{2})/)
  if (fromTracking) return `${fromTracking[1]}-${fromTracking[2]}-${fromTracking[3]}`
  const fromStamp = String(info.timestamp || "").match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  if (fromStamp) return `${fromStamp[1]}-${fromStamp[2].padStart(2, "0")}-${fromStamp[3].padStart(2, "0")}`
  return toYmd(new Date())
}

/** "₱ 1,875.00", "1875" or several lines (summed) → "PHP 1,875.00"; "" if no number. */
function formatAmount(raw?: string): string {
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/[^\d.-]/g, ""))
    .filter((l) => l && l !== "." && l !== "-")
  if (lines.length === 0) return ""
  const sum = lines.reduce((acc, l) => acc + (Number.parseFloat(l) || 0), 0)
  if (!Number.isFinite(sum)) return ""
  return `PHP ${new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(sum)}`
}

/**
 * File name for a downloaded document, e.g.
 * "PR - Purchase of Meals and Snacks - PHP 1,875.00 - 2026-12-10".
 */
export function buildPdfFileName(
  type: string,
  info: { purpose?: string; amount?: string; createdAt?: string; trackingNo?: string; timestamp?: string } = {},
): string {
  let purpose = String(info.purpose || "").replace(/\s+/g, " ").trim()
  if (purpose.length > 80) purpose = `${purpose.slice(0, 80).replace(/\s+\S*$/, "")}…`
  return [type, purpose, formatAmount(info.amount), documentDate(info)].filter(Boolean).join(" - ")
}
