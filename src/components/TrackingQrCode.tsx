import { QRCodeSVG } from "qrcode.react"
import { buildTrackingUrl } from "../lib/trackingUrl"

type TrackingQrCodeProps = {
  /** Tracking number encoded in the QR code. */
  value: string
  /** QR code size in px. */
  size?: number
  /** Show the tracking number as text next to / under the QR code. */
  showValue?: boolean
  /** Font size (px) of the tracking number text. */
  fontSize?: number
  /**
   * "column": tracking number under the QR (default).
   * "row": tracking number to the left of the QR, so the block stays only as
   * tall as the QR (use where vertical space is tight, e.g. the PR header).
   */
  layout?: "column" | "row"
}

/**
 * QR code for a document's tracking number, used on the PR / OBR forms.
 * Scanning it opens the public /track/<trackingNo> page, which shows the
 * document's history as a receipt. Rendered as SVG so it stays sharp in print
 * and in html2canvas PDF exports.
 */
export default function TrackingQrCode({
  value,
  size = 56,
  showValue = true,
  fontSize = 9,
  layout = "column",
}: TrackingQrCodeProps) {
  const v = String(value || "").trim()
  if (!v) return null

  const isRow = layout === "row"

  return (
    <div
      style={{
        display: "inline-flex",
        flexDirection: isRow ? "row" : "column",
        alignItems: "center",
        gap: isRow ? 6 : 2,
        lineHeight: 1,
      }}
      title={`Tracking No. ${v} — scan to view history`}
    >
      {showValue && isRow ? (
        <span
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 2,
            fontFamily: "Consolas, 'Courier New', monospace",
            color: "#000",
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ fontSize: Math.max(6, fontSize - 2), fontFamily: "Arial, sans-serif", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            Tracking No.
          </span>
          <span style={{ fontSize, fontWeight: 700, letterSpacing: "0.02em" }}>{v}</span>
        </span>
      ) : null}
      <QRCodeSVG
        value={buildTrackingUrl(v)}
        size={size}
        level="L"
        marginSize={0}
        bgColor="#ffffff"
        fgColor="#000000"
        role="img"
        aria-label={`QR code for tracking number ${v}`}
      />
      {showValue && !isRow ? (
        <span style={{ fontFamily: "Consolas, 'Courier New', monospace", fontSize, color: "#000", letterSpacing: "0.02em" }}>
          {v}
        </span>
      ) : null}
    </div>
  )
}
