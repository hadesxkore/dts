import { obrNoPrefix } from "../../lib/fund"
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FilePlus2,
  FileText,
  Paperclip,
  Plus,
  Save,
  Send,
  Trash2,
  UserRound,
  X,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { toast } from "../../lib/toast"
import { detectBrands, splitByBrandMatches, type BrandMatch } from "../../lib/brandDetection"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

/* ---------- Shared styles & layout helpers (module-level so inputs keep focus) ---------- */

const FIELD_LABEL = "flex items-center gap-1 text-xs font-medium text-foreground/80"
const FIELD_INPUT =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition placeholder:text-muted-foreground/60 focus:border-info focus:outline-none focus:ring-2 focus:ring-info/20"
const FIELD_READONLY =
  "h-9 w-full cursor-default truncate rounded-md border border-input bg-muted/60 px-3 text-sm text-muted-foreground focus:outline-none"
const FIELD_TEXTAREA =
  "w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-xs transition placeholder:text-muted-foreground/60 focus:border-info focus:outline-none focus:ring-2 focus:ring-info/20"
const SIDE_INPUT =
  "mt-1 h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground transition placeholder:text-muted-foreground/60 focus:border-info focus:outline-none focus:ring-2 focus:ring-info/20"
const BTN_OUTLINE =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
const BTN_TOOL =
  "inline-flex h-8 items-center justify-center gap-1 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground/80 transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-40"

function RequiredMark() {
  return (
    <span className="text-destructive" aria-hidden="true">
      *
    </span>
  )
}

function FormSection({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-lg border border-border bg-card shadow-xs">
      <header className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <span className="inline-flex size-7 items-center justify-center rounded-md bg-info/10 text-info">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

function SignatoryCard({
  title,
  name,
  designation,
  onNameChange,
  onDesignationChange,
}: {
  title: string
  name: string
  designation: string
  onNameChange: (v: string) => void
  onDesignationChange: (v: string) => void
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 shadow-xs">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-info">{title}</div>
      <div className="space-y-2">
        <label className="block">
          <span className="text-[11px] text-muted-foreground">Printed Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            className={SIDE_INPUT}
            placeholder="Printed Name"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-muted-foreground">Position / Designation</span>
          <input
            type="text"
            value={designation}
            onChange={(e) => onDesignationChange(e.target.value)}
            className={SIDE_INPUT}
            placeholder="Designation"
          />
        </label>
      </div>
    </div>
  )
}

function DocToggle({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string
  description: string
  checked: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left transition ${
        checked ? "border-info/30 bg-info/5" : "border-border bg-card hover:bg-muted/40"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{description}</span>
      </span>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${checked ? "bg-info" : "bg-input"}`}
      >
        <span
          className={`inline-block size-4 rounded-full bg-white shadow-sm transition ${checked ? "translate-x-4.5" : "translate-x-0.5"}`}
        />
      </span>
    </button>
  )
}

type NewRequestModalProps = {
  isOpen: boolean
  onClose: () => void
  onSubmit?: (payload: NewRequestPayload) => void
  initialPayload?: Partial<NewRequestPayload>
  title?: string
  submitLabel?: string
}

export type NewRequestPayload = {
  fund: string
  section?: string
  fpp: string
  department: string
  amount: string
  contactNumber: string
  responsibilityCenter: string
  accountCode: string
  email: string
  requestedByName?: string
  requestedByDesignation?: string
  cashAvailabilityName?: string
  cashAvailabilityDesignation?: string
  approvedByName?: string
  approvedByDesignation?: string
  certifiedAName?: string
  certifiedAPosition?: string
  certifiedBName?: string
  certifiedBPosition?: string
  driveLink?: string
  purpose: string
  notes?: string
  prItems?: Array<{
    itemNo: string
    unit: string
    description: string
    quantity: string
    unitCost: string
    totalCost: string
  }>
  prEnabled: boolean
  obrEnabled: boolean
}

export default function NewRequestModal({
  isOpen,
  onClose,
  onSubmit,
  initialPayload,
  title = "New Request",
  submitLabel = "Submit Request",
}: NewRequestModalProps) {
  const PR_PAGE_BREAK_MARKER = "__PR_PAGE_BREAK__"

  const DEFAULT_CASH_AVAILABILITY_NAME = "ALICIA R. MAGPANTAY"
  const DEFAULT_CASH_AVAILABILITY_DESIGNATION = "Provincial Treasurer"
  const DEFAULT_APPROVED_BY_NAME = "JOSE ENRIQUE S. GARCIA III"
  const DEFAULT_APPROVED_BY_DESIGNATION = "Provincial Governor"
  const DEFAULT_BUDGET_UNIT_NAME = "EDUARDO D. BANZON"
  const DEFAULT_BUDGET_UNIT_POSITION = "Provincial Budget Officer"

  const isUpdateMode = submitLabel === "Update"

  const defaultFormData = useMemo(
    () => ({
      fund: "",
      section: "",
      fpp: "",
      department: "",
      amount: "",
      contactNumber: "",
      responsibilityCenter: "",
      accountCode: "",
      email: "",
      driveLink: "",
      purpose: "",
      notes: "",
    }),
    []
  )

  const defaultTableRows = useMemo(
    () =>
      Array(28).fill({
        itemNo: "",
        unit: "",
        description: "",
        quantity: "",
        unitCost: "",
        totalCost: "",
      }),
    []
  )

  const [activeTab, setActiveTab] = useState<"pr" | "obr">("pr")
  const isAdmin = useMemo(() => {
    try {
      const raw = localStorage.getItem("user") || sessionStorage.getItem("user")
      const parsed = raw ? (JSON.parse(raw) as { role?: string } | null) : null
      return parsed?.role === "admin" || parsed?.role === "superadmin"
    } catch {
      return false
    }
  }, [isOpen])

  type OfficeOption = {
    name: string
    head?: string
    headDesignation?: string
    email?: string
  }
  const [officeOptions, setOfficeOptions] = useState<OfficeOption[]>([])
  const [officeOptionsLoading, setOfficeOptionsLoading] = useState(false)

  const [prEnabled, setPrEnabled] = useState(true)
  const [obrEnabled, setObrEnabled] = useState(true)

  const preparedByName = useMemo(() => {
    try {
      const raw = localStorage.getItem("user") || sessionStorage.getItem("user")
      const parsed = raw ? (JSON.parse(raw) as { fullName?: string; username?: string; role?: string } | null) : null
      const role = parsed?.role
      if (role === "admin" || role === "superadmin") return "System Administrator"
      const fullName = String(parsed?.fullName || '').trim()
      if (fullName && fullName.toLowerCase() !== 'admin') return fullName
      const username = String(parsed?.username || '').trim()
      if (!username || username.toLowerCase() === 'admin' || username.toLowerCase() === 'superadmin') {
        return "System Administrator"
      }
      return username
    } catch {
      return ""
    }
  }, [isOpen])

  // Format: "First Name - Office" (e.g. "Peter Carlos - PGO")
  const formatPreparedByLabel = (name: string, office: string) => {
    if (!name || name === "System Administrator") return name
    // Handle "LASTNAME, FIRSTNAME MIDDLE" format
    const commaIdx = name.indexOf(",")
    let firstName = ""
    if (commaIdx !== -1) {
      // Take first word(s) after the comma
      const afterComma = name.slice(commaIdx + 1).trim()
      // Take first two words as first name (e.g. "PETER CARLOS")
      const parts = afterComma.split(/\s+/).filter(Boolean)
      firstName = parts.slice(0, 2).join(" ")
    } else {
      // "FIRSTNAME MIDDLE LASTNAME" — take first two words
      const parts = name.split(/\s+/).filter(Boolean)
      firstName = parts.slice(0, 2).join(" ")
    }
    // Title-case
    firstName = firstName.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    const officeLabel = String(office || "").trim()
    return officeLabel ? `${firstName} - ${officeLabel}` : firstName
  }
  const [deptHeadName, setDeptHeadName] = useState("")
  const [deptHeadDesignation, setDeptHeadDesignation] = useState("")
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false)
  const [pendingSubmitPayload, setPendingSubmitPayload] = useState<NewRequestPayload | null>(null)
  const [formData, setFormData] = useState(defaultFormData)

  const [fundOptions, setFundOptions] = useState<string[]>([])
  const [fundOptionsLoading, setFundOptionsLoading] = useState(false)

  const lastAppliedInitialPayloadRef = useRef<string>("")

  const createEmptyPrPageRows = () =>
    Array.from({ length: 28 }).map(() => ({
      itemNo: "",
      unit: "",
      description: "",
      quantity: "",
      unitCost: "",
      totalCost: "",
    }))

  const [prPages, setPrPages] = useState<ReturnType<typeof createEmptyPrPageRows>[]>([createEmptyPrPageRows()])
  const [activePrPage, setActivePrPage] = useState(0)
  const tableRows = prPages[activePrPage] ?? prPages[0] ?? createEmptyPrPageRows()

  // Brand names / brand-specific models detected in Item Description, per page & row.
  const brandMatchesByPage = useMemo(
    () => prPages.map((page) => page.map((row) => detectBrands(String(row?.description || "")))),
    [prPages]
  )
  const brandViolations = useMemo(() => {
    const list: Array<{ page: number; row: number; matches: BrandMatch[] }> = []
    brandMatchesByPage.forEach((rows, page) => {
      const lastIdx = rows.length - 1
      rows.forEach((matches, row) => {
        if (row === lastIdx) return // TOTAL / SUB-TOTAL row
        if (page > 0 && row === 0) return // BALANCED FORWARDED row
        if (matches.length) list.push({ page, row, matches })
      })
    })
    return list
  }, [brandMatchesByPage])
  const hasBrandViolations = prEnabled && brandViolations.length > 0

  const prPagesLenRef = useRef(prPages.length)

  const prPageCount = prPages.length
  const isLastPrPage = activePrPage === prPageCount - 1

  const [prNo] = useState("")

  // OBR Representative state
  const [obrReps, setObrReps] = useState({
    leftName: "",
    leftPosition: "",
    rightName: "EDUARDO D. BANZON",
    rightPosition: "Provincial Budget Officer"
  })

  // PR Signatories state (Requested by / Cash Availability / Approved by)
  const [prSignatories, setPrSignatories] = useState({
    requestedByName: "",
    requestedByDesignation: "",
    cashAvailabilityName: "ALICIA R. MAGPANTAY",
    cashAvailabilityDesignation: "Provincial Treasurer",
    approvedByName: "JOSE ENRIQUE S. GARCIA III",
    approvedByDesignation: "Provincial Governor",
  })

  const [hasDraft, setHasDraft] = useState(false)

  const getDraftStorageKey = () => {
    try {
      const raw = localStorage.getItem("user")
      const parsed = raw ? (JSON.parse(raw) as { username?: string } | null) : null
      const username = String(parsed?.username || "").trim()
      return `new_request_draft:${username || "_"}`
    } catch {
      return "new_request_draft:_"
    }
  }

  const clearDraft = () => {
    try {
      localStorage.removeItem(getDraftStorageKey())
    } catch {
      // ignore
    }
    setHasDraft(false)
    toast.info("Draft cleared.")
    window.dispatchEvent(new CustomEvent("dts:draft_changed"))
  }

  const saveDraft = () => {
    try {
      const payload = {
        v: 1,
        savedAt: Date.now(),
        formData,
        prEnabled,
        obrEnabled,
        activeTab,
        prPages,
        activePrPage,
        deptHeadName,
        deptHeadDesignation,
        obrReps,
        prSignatories,
      }
      localStorage.setItem(getDraftStorageKey(), JSON.stringify(payload))
      setHasDraft(true)
      setSubmitError("Draft saved.")
      toast.success("Draft saved successfully.")
      window.dispatchEvent(new CustomEvent("dts:draft_changed"))
    } catch {
      setSubmitError("Failed to save draft.")
      toast.error("Failed to save draft.")
    }
  }

  type TableCellEl = HTMLInputElement | HTMLTextAreaElement
  const tableInputRefs = useRef<Array<Array<TableCellEl | null>>>([])

  useEffect(() => {
    prPagesLenRef.current = prPages.length
    setActivePrPage((p) => Math.min(Math.max(0, p), Math.max(0, prPages.length - 1)))
  }, [prPages.length])

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleDepartmentChange = (val: string) => {
    handleInputChange("department", val)

    const match = officeOptions.find(
      (o) => o.name.trim().toLowerCase() === val.trim().toLowerCase()
    )

    if (match) {
      const head = String(match.head || "").trim()
      const desig = String(match.headDesignation || "").trim()
      const email = String(match.email || "").trim()

      if (head) setDeptHeadName(head)
      if (desig) setDeptHeadDesignation(desig)

      if (head || desig) {
        setPrSignatories((prev) => ({
          ...prev,
          requestedByName: head || prev.requestedByName,
          requestedByDesignation: desig || prev.requestedByDesignation,
        }))
        setObrReps((prev) => ({
          ...prev,
          leftName: head || prev.leftName,
          leftPosition: desig || prev.leftPosition,
        }))
      }

      if (email) {
        setFormData((prev) => ({
          ...prev,
          email: prev.email ? prev.email : email,
        }))
      }
    }
  }

  const getMissingDetails = () => {
    const missing: string[] = []

    if (!formData.fund.trim()) missing.push("Fund")
    if (!formData.fpp.trim()) missing.push("FPP")
    if (!formData.department.trim()) missing.push("Department")
    if (!formData.amount.trim()) missing.push("Amount")
    if (!formData.contactNumber.trim()) missing.push("Created by")
    // Required only when OBR is enabled
    if (obrEnabled && !formData.responsibilityCenter.trim()) missing.push("Responsibility Center")
    if (obrEnabled && !formData.accountCode.trim()) missing.push("Account Code")
    if (!formData.email.trim()) missing.push("Email Address")
    if (!formData.purpose.trim()) missing.push("Purpose")
    const driveLink = formData.driveLink.trim()
    if (!driveLink || driveLink.toUpperCase() === "N/A") missing.push("Drive Link")

    return missing
  }

  const handleTableChange = (index: number, field: string, value: string) => {
    if (activePrPage > 0 && index === 0) return
    setPrPages((prev) => {
      const next = prev.map((p) => p.map((r) => ({ ...r })))
      if (!next[activePrPage]) next[activePrPage] = createEmptyPrPageRows()
      next[activePrPage] = next[activePrPage].map((row, i) => (i === index ? { ...row, [field]: value } : row))
      return next
    })
  }

  const deletePrRow = (pageIndex: number, rowIndex: number) => {
    setPrPages((prev) => {
      const next = prev.map((p) => p.map((r) => ({ ...r })))
      const page = next[pageIndex] ?? createEmptyPrPageRows()
      const lastIdx = page.length - 1
      const startIdx = pageIndex > 0 ? 1 : 0

      // Only allow deleting normal item rows inside the inner bordered area
      // startIdx..lastIdx-1 are item rows; lastIdx is TOTAL row
      if (rowIndex < startIdx || rowIndex >= lastIdx) return prev

      const newPage = [...page.slice(0, rowIndex), ...page.slice(rowIndex + 1)]
      next[pageIndex] = newPage
      return next
    })
  }

  const isPrItemRowFilled = (row: {
    itemNo: string
    unit: string
    description: string
    quantity: string
    unitCost: string
    totalCost: string
  }) => {
    return Boolean(String(row.unit || "").trim())
  }

  const sanitizePrCellValue = (field: "unit" | "description" | "quantity" | "unitCost" | "totalCost", raw: string) => {
    const v = String(raw ?? "")
    if (field === "unit") return v.replace(/[0-9]/g, "")
    if (field === "quantity") return v.replace(/[^0-9.,]/g, "")
    if (field === "unitCost") return v.replace(/[^0-9.,]/g, "")
    if (field === "totalCost") return v.replace(/[^0-9.,-]/g, "")
    return v
  }

  const sanitizePrItemNo = (raw: string) => String(raw ?? "").replace(/[^0-9]/g, "")

  const handlePrTablePaste = (startRowIndex: number, startColIndex: 0 | 1 | 2 | 3 | 4 | 5, text: string) => {
    const effectiveStartRowIndex = activePrPage > 0 ? Math.max(1, startRowIndex) : startRowIndex
    const rowsText = String(text || "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")

    const lines = rowsText
      .split("\n")
      .filter((ln, idx, arr) => !(idx === arr.length - 1 && !ln.trim()))

    if (lines.length === 0) return

    const lastRowIndex = tableRows.length - 1
    const colFields: Array<"itemNo" | "unit" | "description" | "quantity" | "unitCost" | "totalCost"> = [
      "itemNo",
      "unit",
      "description",
      "quantity",
      "unitCost",
      "totalCost",
    ]

    const firstCells = lines[0]?.split("\t") || []
    const pastedLooksLikeStartsWithItemNo =
      startColIndex !== 0 &&
      firstCells.length >= 5 &&
      firstCells[0].trim() === sanitizePrItemNo(firstCells[0]) &&
      sanitizePrItemNo(firstCells[0]).length > 0

    const effectiveStartColIndex: 0 | 1 | 2 | 3 | 4 | 5 = pastedLooksLikeStartsWithItemNo ? 0 : startColIndex

    setPrPages((prev) => {
      const next = prev.map((p) => p.map((r) => ({ ...r })))
      if (!next[activePrPage]) next[activePrPage] = createEmptyPrPageRows()
      const pageRows = next[activePrPage]
      for (let r = 0; r < lines.length; r++) {
        const targetRow = effectiveStartRowIndex + r
        if (targetRow >= lastRowIndex) break

        const cells = lines[r].split("\t")

        if (effectiveStartColIndex === 0 && cells.length > colFields.length) {
          const itemNoRaw = cells[0] ?? ""
          const unitRaw = cells[1] ?? ""
          const qtyRaw = cells.at(-3) ?? ""
          const unitCostRaw = cells.at(-2) ?? ""
          const totalCostRaw = cells.at(-1) ?? ""
          const descRaw = cells.slice(2, Math.max(2, cells.length - 3)).join(" ").replace(/\s+/g, " ")

          pageRows[targetRow] = {
            ...pageRows[targetRow],
            itemNo: sanitizePrItemNo(itemNoRaw),
            unit: sanitizePrCellValue("unit", unitRaw),
            description: sanitizePrCellValue("description", descRaw),
            quantity: sanitizePrCellValue("quantity", qtyRaw),
            unitCost: sanitizePrCellValue("unitCost", unitCostRaw),
            totalCost: sanitizePrCellValue("totalCost", totalCostRaw),
          }
          continue
        }

        for (let c = 0; c < cells.length; c++) {
          const targetCol = effectiveStartColIndex + c
          if (targetCol >= colFields.length) break

          const field = colFields[targetCol]
          const currentValue = pageRows[targetRow]?.[field] ?? ""
          const raw = String(cells[c] ?? "")
          const sanitized =
            field === "itemNo"
              ? sanitizePrItemNo(raw)
              : sanitizePrCellValue(field as any, raw)
          pageRows[targetRow] = { ...pageRows[targetRow], [field]: sanitized || currentValue }
        }
      }
      return next
    })
  }

  const parseMoney = (value: string) => {
    const normalized = value.replace(/,/g, "").trim()
    const n = Number.parseFloat(normalized)
    return Number.isFinite(n) ? n : NaN
  }

  const computeRowTotal = (row: { quantity: string; unitCost: string; totalCost: string }) => {
    const pastedTotal = parseMoney(row.totalCost)
    if (Number.isFinite(pastedTotal)) return pastedTotal
    const qty = parseMoney(row.quantity)
    const unitCost = parseMoney(row.unitCost)
    return Number.isFinite(qty) && Number.isFinite(unitCost) ? qty * unitCost : 0
  }

  const formatMoneyNumber = (value: number) => {
    if (!Number.isFinite(value)) return ""
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  }

  const formatPesoInput = (raw: string, finalize: boolean) => {
    const s = String(raw || '').replace(/₱/g, '').trim()
    if (!s) return ''

    const cleaned = s.replace(/,/g, '').replace(/[^0-9.]/g, '')
    if (!cleaned) return ''

    const dotIdx = cleaned.indexOf('.')
    const intPartRaw = dotIdx >= 0 ? cleaned.slice(0, dotIdx) : cleaned
    const decPartRaw = dotIdx >= 0 ? cleaned.slice(dotIdx + 1) : ''

    const intPart = intPartRaw.replace(/^0+(?=\d)/, '')
    const formattedInt = intPart
      ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(intPart))
      : '0'

    if (!finalize) {
      const nextDec = decPartRaw.slice(0, 2)
      if (dotIdx >= 0) {
        return `₱\u00A0${formattedInt}.${nextDec}`
      }
      return `₱\u00A0${formattedInt}`
    }

    const n = Number.parseFloat(cleaned)
    if (!Number.isFinite(n)) return ''
    return `₱\u00A0${formatMoneyNumber(n)}`
  }

  const focusTableCell = (rowIndex: number, colIndex: number) => {
    const el = tableInputRefs.current?.[rowIndex]?.[colIndex]
    if (el) el.focus()
  }

  const handleTableArrowNav = (e: KeyboardEvent<TableCellEl>, rowIndex: number, colIndex: number) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown" && e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()

    const lastRowIndex = tableRows.length - 1
    if (rowIndex === lastRowIndex) return

    if (e.key === "ArrowLeft") {
      focusTableCell(rowIndex, Math.max(0, colIndex - 1))
      return
    }

    if (e.key === "ArrowRight") {
      focusTableCell(rowIndex, Math.min(5, colIndex + 1))
      return
    }

    if (e.key === "ArrowUp") {
      const rawTarget = Math.max(0, rowIndex - 1)
      const targetRow = activePrPage > 0 && rawTarget === 0 ? 1 : rawTarget
      focusTableCell(targetRow, colIndex)
      return
    }

    if (e.key === "ArrowDown") {
      const targetRow = Math.min(lastRowIndex - 1, rowIndex + 1)
      focusTableCell(targetRow, colIndex)
    }
  }

  const lastTableRowIndex = tableRows.length - 1
  const pageItemsStartIndex = activePrPage > 0 ? 1 : 0
  const pageSubTotal = tableRows.slice(pageItemsStartIndex, lastTableRowIndex).reduce((sum, r) => sum + computeRowTotal(r), 0)

  const grandTotal = prPages.reduce((sum, page, pageIndex) => {
    const lastIdx = page.length - 1
    const startIdx = pageIndex > 0 ? 1 : 0
    const pageSum = page.slice(startIdx, lastIdx).reduce((s2, r) => s2 + computeRowTotal(r), 0)
    return sum + pageSum
  }, 0)

  const balancedForwardedAmount = prPages
    .slice(0, Math.max(0, activePrPage))
    .reduce((sum, page, pageIndex) => {
      const lastIdx = page.length - 1
      const startIdx = pageIndex > 0 ? 1 : 0
      const pageSum = page.slice(startIdx, lastIdx).reduce((s2, r) => s2 + computeRowTotal(r), 0)
      return sum + pageSum
    }, 0)
  const balancedForwardedText = balancedForwardedAmount ? `₱\u00A0${formatMoneyNumber(balancedForwardedAmount)}` : ""

  const grandTotalText = grandTotal ? `₱\u00A0${formatMoneyNumber(grandTotal)}` : ""
  const pageSubTotalText = pageSubTotal ? `₱\u00A0${formatMoneyNumber(pageSubTotal)}` : ""

  const amountEditable = !prEnabled && obrEnabled

  useEffect(() => {
    if (!isOpen) return
      ; (async () => {
        let username = ""
        let office: string | null = null

        try {
          const rawUser = localStorage.getItem("user")
          const parsedUser = rawUser
            ? (JSON.parse(rawUser) as { username?: string; office?: string } | null)
            : null

          username = String(parsedUser?.username || "").trim()
          if (!username) return

          office =
            typeof parsedUser?.office === "string" && parsedUser.office.trim()
              ? parsedUser.office.trim()
              : null

          if (office) {
            setFormData((prev) => (prev.department.trim() ? prev : { ...prev, department: office as string }))
          }

          if (preparedByName) {
            setFormData((prev) => ({ ...prev, contactNumber: preparedByName }))
          }
        } catch {
          return
        }

        // Prefer official Office Head + Designation (Admin Offices) for Requested by
        // so it appears immediately when opening the modal.
        try {
          if (office) {
            const token = localStorage.getItem('token')
            const res = await fetch(`${API_URL}/offices`, {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            })

            if (res.ok) {
              const data = (await res.json().catch(() => ({}))) as {
                offices?: Array<{ name?: string; head?: string; headDesignation?: string }>
              }

              const match = (data.offices || []).find((o) => {
                const name = String(o?.name || '').trim().toLowerCase()
                return name && name === String(office || '').trim().toLowerCase()
              })

              const head = String(match?.head || '').trim()
              const desig = String(match?.headDesignation || '').trim()
              if (head) setDeptHeadName(head)
              if (desig) setDeptHeadDesignation(desig)
              if (head || desig) {
                setObrReps((prev) => ({
                  ...prev,
                  leftName: String(prev.leftName || "").trim() ? prev.leftName : head || prev.leftName,
                  leftPosition: String(prev.leftPosition || "").trim() ? prev.leftPosition : desig || prev.leftPosition,
                }))
                setPrSignatories((prev) => ({
                  ...prev,
                  requestedByName: String(prev.requestedByName || "").trim() ? prev.requestedByName : head || prev.requestedByName,
                  requestedByDesignation: String(prev.requestedByDesignation || "").trim()
                    ? prev.requestedByDesignation
                    : desig || prev.requestedByDesignation,
                }))
              }
            }
          }
        } catch {
          // ignore
        }

        const settingsKey = `user_profile_settings:${username}`

        try {
          const token = localStorage.getItem('token')
          const res = await fetch(`${API_URL}/profile`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          })

          if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as {
              profile?: {
                officeEmail?: string
                contactNumber?: string
                deptHead?: string
                deptHeadDesignation?: string
              }
            }

            const profile = data?.profile
            if (profile) {
              try {
                localStorage.setItem(
                  settingsKey,
                  JSON.stringify({
                    officeEmail: typeof profile.officeEmail === 'string' ? profile.officeEmail : '',
                    contactNumber: typeof profile.contactNumber === 'string' ? profile.contactNumber : '',
                    deptHead: typeof profile.deptHead === 'string' ? profile.deptHead : '',
                    deptHeadDesignation: typeof profile.deptHeadDesignation === 'string' ? profile.deptHeadDesignation : '',
                  })
                )
              } catch {
                // ignore
              }

              const nextEmail =
                typeof profile.officeEmail === "string" && profile.officeEmail.trim() ? profile.officeEmail.trim() : null
              const nextName = typeof profile.deptHead === "string" && profile.deptHead.trim() ? profile.deptHead.trim() : null
              const nextDesig =
                typeof profile.deptHeadDesignation === "string" && profile.deptHeadDesignation.trim()
                  ? profile.deptHeadDesignation.trim()
                  : null

              if (nextEmail) {
                setFormData((prev) => ({ ...prev, email: nextEmail }))
              }
              // contactNumber is used as "Created by" and should be the logged-in user's full name.
              // Keep it controlled by preparedByName rather than profile/local settings.
              setSubmitError(null)
              if (nextName) setDeptHeadName(nextName)
              if (nextDesig) setDeptHeadDesignation(nextDesig)

              if (nextName || nextDesig) {
                setObrReps((prev) => ({
                  ...prev,
                  leftName: String(prev.leftName || "").trim() ? prev.leftName : nextName ?? prev.leftName,
                  leftPosition: String(prev.leftPosition || "").trim() ? prev.leftPosition : nextDesig ?? prev.leftPosition,
                }))
                setPrSignatories((prev) => ({
                  ...prev,
                  requestedByName: String(prev.requestedByName || "").trim() ? prev.requestedByName : nextName ?? prev.requestedByName,
                  requestedByDesignation: String(prev.requestedByDesignation || "").trim()
                    ? prev.requestedByDesignation
                    : nextDesig ?? prev.requestedByDesignation,
                }))
              }
              return
            }
          }
        } catch {
          // ignore
        }

        try {
          const rawSettings = localStorage.getItem(settingsKey)
          if (!rawSettings) return

          const parsed = JSON.parse(rawSettings) as {
            officeEmail?: string
            contactNumber?: string
            deptHead?: string
            deptHeadDesignation?: string
          }

          const nextEmail =
            typeof parsed.officeEmail === "string" && parsed.officeEmail.trim() ? parsed.officeEmail.trim() : null

          const nextName = typeof parsed.deptHead === "string" && parsed.deptHead.trim() ? parsed.deptHead.trim() : null
          const nextDesig =
            typeof parsed.deptHeadDesignation === "string" && parsed.deptHeadDesignation.trim()
              ? parsed.deptHeadDesignation.trim()
              : null

          if (nextEmail) {
            setFormData((prev) => ({ ...prev, email: nextEmail }))
          }
          // contactNumber is used as "Created by" and should be the logged-in user's full name.
          // Keep it controlled by preparedByName rather than profile/local settings.
          setSubmitError(null)
          if (nextName) setDeptHeadName(nextName)
          if (nextDesig) setDeptHeadDesignation(nextDesig)

          if (nextName || nextDesig) {
            setObrReps((prev) => ({
              ...prev,
              leftName: String(prev.leftName || "").trim() ? prev.leftName : nextName ?? prev.leftName,
              leftPosition: String(prev.leftPosition || "").trim() ? prev.leftPosition : nextDesig ?? prev.leftPosition,
            }))
            setPrSignatories((prev) => ({
              ...prev,
              requestedByName: String(prev.requestedByName || "").trim() ? prev.requestedByName : nextName ?? prev.requestedByName,
              requestedByDesignation: String(prev.requestedByDesignation || "").trim()
                ? prev.requestedByDesignation
                : nextDesig ?? prev.requestedByDesignation,
            }))
          }
        } catch {
          // ignore
        }
      })()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
      ; (async () => {
        try {
          setFundOptionsLoading(true)
          setOfficeOptionsLoading(true)
          const token = localStorage.getItem("token") || sessionStorage.getItem("token")
          const headers = token ? { Authorization: `Bearer ${token}` } : undefined

          const [fundRes, offRes, depRes] = await Promise.allSettled([
            fetch(`${API_URL}/source-of-funds`, { headers }),
            fetch(`${API_URL}/offices`, { headers }),
            fetch(`${API_URL}/departments`, { headers }),
          ])

          if (fundRes.status === "fulfilled" && fundRes.value.ok) {
            const data = await fundRes.value.json().catch(() => ({}))
            const list = Array.isArray((data as any)?.sourceOfFunds) ? (data as any).sourceOfFunds : []
            const names: string[] = list
              .filter((s: any) => !s || s.status !== "archived")
              .map((s: any) => String(s?.name || "").trim())
              .filter((n: string) => Boolean(n))

            const deduped: string[] = Array.from(new Set<string>(names))
            deduped.sort((a, b) => a.localeCompare(b))
            setFundOptions(deduped)
          }

          const optionsMap = new Map<string, OfficeOption>()
          if (offRes.status === "fulfilled" && offRes.value.ok) {
            const offData = await offRes.value.json().catch(() => ({}))
            const list = Array.isArray(offData?.offices) ? offData.offices : []
            for (const o of list) {
              if (o?.status === "archived") continue
              const name = String(o?.name || "").trim()
              if (!name) continue
              optionsMap.set(name.toLowerCase(), {
                name,
                head: String(o?.head || "").trim(),
                headDesignation: String(o?.headDesignation || "").trim(),
                email: String(o?.email || "").trim(),
              })
            }
          }

          if (depRes.status === "fulfilled" && depRes.value.ok) {
            const depData = await depRes.value.json().catch(() => ({}))
            const list = Array.isArray(depData?.departments) ? depData.departments : []
            for (const d of list) {
              if (d?.status === "archived") continue
              const name = String(d?.name || "").trim()
              if (!name) continue
              if (!optionsMap.has(name.toLowerCase())) {
                optionsMap.set(name.toLowerCase(), {
                  name,
                  head: "",
                  headDesignation: "",
                  email: "",
                })
              }
            }
          }

          const sortedOffices = Array.from(optionsMap.values()).sort((a, b) => a.name.localeCompare(b.name))
          setOfficeOptions(sortedOffices)
        } catch {
          // ignore
        } finally {
          setFundOptionsLoading(false)
          setOfficeOptionsLoading(false)
        }
      })()
  }, [isOpen])

  // When modal closes in update mode, forget the last applied payload so that
  // next open reloads fresh data from the server-sourced initialPayload.
  useEffect(() => {
    if (isOpen) return
    lastAppliedInitialPayloadRef.current = ""
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    if (initialPayload) return
    if (lastAppliedInitialPayloadRef.current) return

    setActiveTab("pr")
    setPrEnabled(true)
    setObrEnabled(true)

    try {
      const rawUser = localStorage.getItem("user") || sessionStorage.getItem("user")
      const parsedUser = rawUser
        ? (JSON.parse(rawUser) as { username?: string; office?: string; role?: string } | null)
        : null

      const username = parsedUser?.username
      const role = parsedUser?.role
      const isAdminUser = role === "admin" || role === "superadmin"
      const office = typeof parsedUser?.office === "string" && parsedUser.office.trim() ? parsedUser.office.trim() : ""

      const next = { ...defaultFormData }
      if (!isAdminUser && office) next.department = office
      if (preparedByName) next.contactNumber = preparedByName

      if (username) {
        const rawSettings = localStorage.getItem(`user_profile_settings:${username}`)
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings) as { officeEmail?: string; contactNumber?: string }
          const nextEmail =
            typeof parsed.officeEmail === "string" && parsed.officeEmail.trim() ? parsed.officeEmail.trim() : null

          if (nextEmail) next.email = nextEmail
        }
      }

      setFormData(next)
    } catch {
      setFormData({ ...defaultFormData, contactNumber: preparedByName || "" })
    }
    setPrPages([createEmptyPrPageRows()])
    setActivePrPage(0)
    setSubmitError(null)
  }, [defaultFormData, defaultTableRows, initialPayload, isOpen, preparedByName])

  useEffect(() => {
    if (!isOpen) return
    if (isUpdateMode) return

    try {
      const raw = localStorage.getItem(getDraftStorageKey())
      if (!raw) {
        setHasDraft(false)
        return
      }

      const draft = JSON.parse(raw) as {
        v?: number
        formData?: typeof formData
        prEnabled?: boolean
        obrEnabled?: boolean
        activeTab?: "pr" | "obr"
        prPages?: Array<Array<{ itemNo?: string; unit?: string; description?: string; quantity?: string; unitCost?: string; totalCost?: string }>>
        activePrPage?: number
        deptHeadName?: string
        deptHeadDesignation?: string
        obrReps?: { leftName?: string; leftPosition?: string; rightName?: string; rightPosition?: string }
        prSignatories?: { requestedByName?: string; requestedByDesignation?: string; cashAvailabilityName?: string; cashAvailabilityDesignation?: string; approvedByName?: string; approvedByDesignation?: string }
      }

      if (draft && typeof draft === "object") {
        setHasDraft(true)
      }

      if (draft?.formData && typeof draft.formData === "object") {
        setFormData((prev) => ({ ...prev, ...draft.formData }))
      }
      if (typeof draft?.prEnabled === "boolean") setPrEnabled(draft.prEnabled)
      if (typeof draft?.obrEnabled === "boolean") setObrEnabled(draft.obrEnabled)
      if (draft?.activeTab === "pr" || draft?.activeTab === "obr") setActiveTab(draft.activeTab)

      if (Array.isArray(draft?.prPages) && draft.prPages.length > 0) {
        const nextPages = draft.prPages.map((page, pageIndex) => {
          const rows = Array.isArray(page) ? page : []
          const empty = createEmptyPrPageRows()
          const startIdx = pageIndex > 0 ? 1 : 0
          for (let i = startIdx; i < Math.min(empty.length, rows.length); i++) {
            const r = rows[i] || {}
            empty[i] = {
              itemNo: String(r.itemNo || ""),
              unit: String(r.unit || ""),
              description: String(r.description || ""),
              quantity: String(r.quantity || ""),
              unitCost: String(r.unitCost || ""),
              totalCost: String(r.totalCost || ""),
            }
          }
          return empty
        })
        setPrPages(nextPages)
        const nextActive = typeof draft.activePrPage === "number" ? draft.activePrPage : 0
        setActivePrPage(Math.max(0, Math.min(nextActive, nextPages.length - 1)))
      }

      if (typeof draft?.deptHeadName === "string") setDeptHeadName(draft.deptHeadName)
      if (typeof draft?.deptHeadDesignation === "string") setDeptHeadDesignation(draft.deptHeadDesignation)
      if (draft?.obrReps && typeof draft.obrReps === "object") {
        setObrReps((prev) => ({
          ...prev,
          leftName: typeof draft.obrReps?.leftName === "string" ? draft.obrReps.leftName : prev.leftName,
          leftPosition: typeof draft.obrReps?.leftPosition === "string" ? draft.obrReps.leftPosition : prev.leftPosition,
          rightName: typeof draft.obrReps?.rightName === "string" ? draft.obrReps.rightName : prev.rightName,
          rightPosition: typeof draft.obrReps?.rightPosition === "string" ? draft.obrReps.rightPosition : prev.rightPosition,
        }))
      }
      if (draft?.prSignatories && typeof draft.prSignatories === "object") {
        setPrSignatories((prev) => ({
          requestedByName: typeof draft.prSignatories?.requestedByName === "string" ? draft.prSignatories.requestedByName : prev.requestedByName,
          requestedByDesignation: typeof draft.prSignatories?.requestedByDesignation === "string" ? draft.prSignatories.requestedByDesignation : prev.requestedByDesignation,
          cashAvailabilityName: typeof draft.prSignatories?.cashAvailabilityName === "string" ? draft.prSignatories.cashAvailabilityName : prev.cashAvailabilityName,
          cashAvailabilityDesignation: typeof draft.prSignatories?.cashAvailabilityDesignation === "string" ? draft.prSignatories.cashAvailabilityDesignation : prev.cashAvailabilityDesignation,
          approvedByName: typeof draft.prSignatories?.approvedByName === "string" ? draft.prSignatories.approvedByName : prev.approvedByName,
          approvedByDesignation: typeof draft.prSignatories?.approvedByDesignation === "string" ? draft.prSignatories.approvedByDesignation : prev.approvedByDesignation,
        }))
      }
    } catch {
      setHasDraft(false)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    if (!initialPayload) return

    const payloadSig = (() => {
      try {
        return JSON.stringify(initialPayload)
      } catch {
        return ""
      }
    })()
    if (payloadSig && lastAppliedInitialPayloadRef.current === payloadSig) return
    lastAppliedInitialPayloadRef.current = payloadSig

    setFormData((prev) => ({
      ...prev,
      fund: typeof initialPayload.fund === "string" ? initialPayload.fund : prev.fund,
      section: typeof initialPayload.section === "string" ? initialPayload.section : prev.section,
      fpp: typeof initialPayload.fpp === "string" ? initialPayload.fpp : prev.fpp,
      department: typeof initialPayload.department === "string" ? initialPayload.department : prev.department,
      amount: typeof initialPayload.amount === "string" ? initialPayload.amount : prev.amount,
      contactNumber: preparedByName || prev.contactNumber,
      responsibilityCenter:
        typeof initialPayload.responsibilityCenter === "string" ? initialPayload.responsibilityCenter : prev.responsibilityCenter,
      accountCode: typeof initialPayload.accountCode === "string" ? initialPayload.accountCode : prev.accountCode,
      email: typeof initialPayload.email === "string" ? initialPayload.email : prev.email,
      driveLink: typeof initialPayload.driveLink === "string" ? initialPayload.driveLink : prev.driveLink,
      purpose: typeof initialPayload.purpose === "string" ? initialPayload.purpose : prev.purpose,
      notes: typeof initialPayload.notes === "string" ? initialPayload.notes : prev.notes,
    }))

    if (typeof initialPayload.prEnabled === "boolean") setPrEnabled(initialPayload.prEnabled)
    if (typeof initialPayload.obrEnabled === "boolean") setObrEnabled(initialPayload.obrEnabled)

    setActiveTab("pr")

    if (Array.isArray(initialPayload.prItems)) {
      const payloadItems = initialPayload.prItems

      const pagesItems: Array<typeof payloadItems> = (() => {
        const hasMarkers = payloadItems.some((it) => String(it?.description || "").trim() === PR_PAGE_BREAK_MARKER)
        if (!hasMarkers) return [payloadItems]

        const acc: Array<typeof payloadItems> = [[]]
        for (const it of payloadItems) {
          const isMarker = String(it?.description || "").trim() === PR_PAGE_BREAK_MARKER
          if (isMarker) {
            acc.push([])
          } else {
            acc[acc.length - 1].push(it)
          }
        }

        return acc.length ? acc : [payloadItems]
      })()

      const pagesNeeded = Math.max(1, pagesItems.length)
      const nextPages = Array.from({ length: pagesNeeded }).map(() => createEmptyPrPageRows())

      for (let pageIdx = 0; pageIdx < pagesItems.length; pageIdx++) {
        const pageItems = pagesItems[pageIdx]
        const startRowIdx = pageIdx > 0 ? 1 : 0
        const maxItemsThisPage = pageIdx > 0 ? 26 : 27
        for (let i = 0; i < Math.min(pageItems.length, maxItemsThisPage); i++) {
          const rowIdx = startRowIdx + i
          const it = pageItems[i]
          nextPages[pageIdx][rowIdx] = {
            itemNo: "",
            unit: String(it?.unit || ""),
            description: String(it?.description || ""),
            quantity: String(it?.quantity || ""),
            unitCost: String(it?.unitCost || ""),
            totalCost: String(it?.totalCost || ""),
          }
        }
      }

      setPrPages(nextPages)
      setActivePrPage(0)
    }

    setPrSignatories((prev) => ({
      ...prev,
      requestedByName:
        typeof initialPayload.requestedByName === "string" && initialPayload.requestedByName.trim()
          ? initialPayload.requestedByName
          : prev.requestedByName,
      requestedByDesignation:
        typeof initialPayload.requestedByDesignation === "string" && initialPayload.requestedByDesignation.trim()
          ? initialPayload.requestedByDesignation
          : prev.requestedByDesignation,
      cashAvailabilityName:
        typeof initialPayload.cashAvailabilityName === "string" && initialPayload.cashAvailabilityName.trim()
          ? initialPayload.cashAvailabilityName
          : prev.cashAvailabilityName,
      cashAvailabilityDesignation:
        typeof initialPayload.cashAvailabilityDesignation === "string" && initialPayload.cashAvailabilityDesignation.trim()
          ? initialPayload.cashAvailabilityDesignation
          : prev.cashAvailabilityDesignation,
      approvedByName:
        typeof initialPayload.approvedByName === "string" && initialPayload.approvedByName.trim()
          ? initialPayload.approvedByName
          : prev.approvedByName,
      approvedByDesignation:
        typeof initialPayload.approvedByDesignation === "string" && initialPayload.approvedByDesignation.trim()
          ? initialPayload.approvedByDesignation
          : prev.approvedByDesignation,
    }))

    setObrReps((prev) => ({
      ...prev,
      leftName:
        typeof initialPayload.certifiedAName === "string" && initialPayload.certifiedAName.trim()
          ? initialPayload.certifiedAName
          : prev.leftName,
      leftPosition:
        typeof initialPayload.certifiedAPosition === "string" && initialPayload.certifiedAPosition.trim()
          ? initialPayload.certifiedAPosition
          : prev.leftPosition,
      rightName:
        typeof initialPayload.certifiedBName === "string" && initialPayload.certifiedBName.trim()
          ? initialPayload.certifiedBName
          : prev.rightName,
      rightPosition:
        typeof initialPayload.certifiedBPosition === "string" && initialPayload.certifiedBPosition.trim()
          ? initialPayload.certifiedBPosition
          : prev.rightPosition,
    }))

    setSubmitError(null)
  }, [initialPayload, isOpen])

  useEffect(() => {
    if (!isOpen) return
    if (!prEnabled) return
    setFormData((prev) => ({ ...prev, amount: grandTotalText }))
  }, [grandTotalText, isOpen, prEnabled])

  useEffect(() => {
    if (!submitError) return
    const t = window.setTimeout(() => setSubmitError(null), 3500)
    return () => window.clearTimeout(t)
  }, [submitError])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose()
      }}
    >
      {submitError ? (
        <div className="fixed right-3 top-3 z-60 w-[min(380px,calc(100vw-1.5rem))] rounded-md border border-destructive/25 bg-card px-3 py-2 text-xs text-destructive shadow-lg">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 wrap-break-word">{submitError}</div>
            <button
              type="button"
              onClick={() => setSubmitError(null)}
              className="inline-flex size-5 items-center justify-center rounded text-destructive hover:bg-destructive/8"
              aria-label="Close"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
              <FilePlus2 className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold leading-tight text-foreground">{title}</h2>
              <p className="text-xs text-muted-foreground">
                Fill in the request details, then complete the{" "}
                {prEnabled && obrEnabled ? "PR and OBR forms" : prEnabled ? "PR form" : "OBR form"}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Scrollable Content + Side Panel */}
        <div className="flex flex-1 overflow-hidden">
          {/* Main Scrollable Content */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-muted/30 p-5">
            {/* Request Details */}
            <FormSection
              icon={<ClipboardList className="size-4" />}
              title="Request Details"
              description="Funding and accounting information for this request."
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="new-request-fund" className={FIELD_LABEL}>
                    Fund <RequiredMark />
                  </label>
                  <select
                    id="new-request-fund"
                    value={formData.fund}
                    onChange={(e) => handleInputChange("fund", e.target.value)}
                    required
                    className={`${FIELD_INPUT} px-2`}
                  >
                    <option value="">Select fund...</option>
                    {fundOptionsLoading ? <option value="">Loading...</option> : null}
                    {formData.fund && !fundOptions.includes(formData.fund) ? (
                      <option value={formData.fund}>{formData.fund}</option>
                    ) : null}
                    {fundOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-request-section" className={FIELD_LABEL}>
                    Section <span className="font-normal text-muted-foreground">(optional)</span>
                  </label>
                  <input
                    id="new-request-section"
                    type="text"
                    value={formData.section}
                    onChange={(e) => handleInputChange("section", e.target.value)}
                    placeholder="N/A"
                    className={FIELD_INPUT}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-request-fpp" className={FIELD_LABEL}>
                    FPP <RequiredMark />
                  </label>
                  <input
                    id="new-request-fpp"
                    type="text"
                    value={formData.fpp}
                    onChange={(e) => handleInputChange("fpp", e.target.value)}
                    required
                    className={FIELD_INPUT}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="new-request-responsibility-center" className={FIELD_LABEL}>
                    Responsibility Center {obrEnabled ? <RequiredMark /> : null}
                  </label>
                  <input
                    id="new-request-responsibility-center"
                    type="text"
                    value={formData.responsibilityCenter}
                    onChange={(e) => handleInputChange("responsibilityCenter", e.target.value)}
                    required={obrEnabled}
                    className={FIELD_INPUT}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-request-account-code" className={FIELD_LABEL}>
                    Account Code {obrEnabled ? <RequiredMark /> : null}
                  </label>
                  <input
                    id="new-request-account-code"
                    type="text"
                    value={formData.accountCode}
                    onChange={(e) => handleInputChange("accountCode", e.target.value)}
                    required={obrEnabled}
                    className={FIELD_INPUT}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-request-amount" className={FIELD_LABEL}>
                    Amount <RequiredMark />
                    {!amountEditable && prEnabled ? (
                      <span className="font-normal text-muted-foreground">(auto from PR total)</span>
                    ) : null}
                  </label>
                  <input
                    id="new-request-amount"
                    type="text"
                    value={formData.amount}
                    readOnly={!amountEditable}
                    onChange={(e) => {
                      if (!amountEditable) return
                      handleInputChange("amount", formatPesoInput(e.target.value, false))
                    }}
                    onBlur={() => {
                      if (!amountEditable) return
                      setFormData((prev) => ({ ...prev, amount: formatPesoInput(prev.amount, true) }))
                    }}
                    required
                    placeholder="₱ 0.00"
                    className={`${amountEditable ? FIELD_INPUT : FIELD_READONLY} tabular-nums ${
                      formData.amount ? "font-semibold text-foreground" : ""
                    }`}
                  />
                </div>
              </div>
            </FormSection>

            {/* Requester */}
            <FormSection
              icon={<UserRound className="size-4" />}
              title="Requester"
              description="Requesting office and contact information."
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="new-request-department" className={FIELD_LABEL}>
                    Department <RequiredMark />
                  </label>
                  {isAdmin ? (
                    <div className="relative">
                      <input
                        id="new-request-department"
                        type="text"
                        list="new-request-department-list"
                        value={formData.department}
                        onChange={(e) => handleDepartmentChange(e.target.value)}
                        placeholder="Select or type department..."
                        required
                        className={FIELD_INPUT}
                      />
                      <datalist id="new-request-department-list">
                        {officeOptions.map((o) => (
                          <option key={o.name} value={o.name}>
                            {o.head ? `${o.name} (Head: ${o.head})` : o.name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  ) : (
                    <input
                      id="new-request-department"
                      type="text"
                      value={formData.department}
                      title={formData.department}
                      readOnly
                      required
                      className={FIELD_READONLY}
                    />
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-request-contact-number" className={FIELD_LABEL}>
                    Created by
                  </label>
                  <input
                    id="new-request-contact-number"
                    type="text"
                    value={formData.contactNumber}
                    title={formData.contactNumber}
                    readOnly
                    required
                    className={FIELD_READONLY}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-request-email" className={FIELD_LABEL}>
                    Email Address <RequiredMark />
                  </label>
                  <input
                    id="new-request-email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleInputChange("email", e.target.value)}
                    required
                    placeholder="name@example.com"
                    className={FIELD_INPUT}
                  />
                </div>
              </div>
            </FormSection>

            {/* Purpose & Attachments */}
            <FormSection
              icon={<Paperclip className="size-4" />}
              title="Purpose & Attachments"
              description="Describe what this request is for and link any supporting files."
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="new-request-purpose" className={FIELD_LABEL}>
                    Purpose <RequiredMark />
                  </label>
                  <textarea
                    id="new-request-purpose"
                    value={formData.purpose}
                    onChange={(e) => handleInputChange("purpose", e.target.value)}
                    rows={3}
                    required
                    placeholder="State the purpose of this request..."
                    className={FIELD_TEXTAREA}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="new-request-notes" className={FIELD_LABEL}>
                      Notes <span className="font-normal text-muted-foreground">(appears in OBR particulars)</span>
                    </label>
                    <textarea
                      id="new-request-notes"
                      value={formData.notes}
                      onChange={(e) => handleInputChange("notes", e.target.value)}
                      rows={3}
                      className={FIELD_TEXTAREA}
                      placeholder="Additional notes to appear in OBR particulars..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="new-request-drive-link" className={FIELD_LABEL}>
                      Drive Link <RequiredMark />
                    </label>
                    <input
                      id="new-request-drive-link"
                      type="text"
                      value={formData.driveLink}
                      onChange={(e) => handleInputChange("driveLink", e.target.value)}
                      required
                      placeholder="https://drive.google.com/..."
                      className={FIELD_INPUT}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Share a link to other attachments that need to be checked.
                    </p>
                  </div>
                </div>
              </div>
            </FormSection>

            {/* Table Editor Area - Conditional PR/OBR */}
            <section className="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex size-7 items-center justify-center rounded-md bg-info/10 text-info">
                    <FileText className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {activeTab === "pr" ? "Purchase Request" : "Obligation Request"}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {activeTab === "pr" ? "Enter the items being requested." : "Review the OBR details."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* PR / OBR tabs */}
                  <div className="inline-flex rounded-md border border-input bg-muted/50 p-0.5" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "pr"}
                      disabled={!prEnabled}
                      onClick={() => setActiveTab("pr")}
                      className={`h-7 rounded px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        activeTab === "pr" ? "bg-card text-info shadow-xs" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      PR
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "obr"}
                      disabled={!obrEnabled}
                      onClick={() => setActiveTab("obr")}
                      className={`h-7 rounded px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        activeTab === "obr" ? "bg-card text-info shadow-xs" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      OBR
                    </button>
                  </div>

                  {activeTab === "pr" && prEnabled ? (
                    <>
                      <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActivePrPage((p) => Math.max(0, p - 1))}
                          disabled={activePrPage === 0}
                          className={`${BTN_TOOL} px-1.5`}
                          aria-label="Previous page"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <span className="min-w-14 text-center text-xs font-medium tabular-nums text-muted-foreground">
                          Page {activePrPage + 1} / {Math.max(1, prPageCount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActivePrPage((p) => Math.min(prPageCount - 1, p + 1))}
                          disabled={activePrPage >= prPageCount - 1}
                          className={`${BTN_TOOL} px-1.5`}
                          aria-label="Next page"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPrPages((prev) => {
                            const next = [...prev]
                            const page = next[activePrPage]
                            const lastIdx = page.length - 1
                            const newRow = {
                              itemNo: "",
                              unit: "",
                              description: "",
                              quantity: "",
                              unitCost: "",
                              totalCost: "",
                            }
                            const newPage = [...page.slice(0, lastIdx), newRow, page[lastIdx]]
                            next[activePrPage] = newPage
                            const newRowIndex = newPage.length - 2
                            setTimeout(() => { focusTableCell(newRowIndex, 0) }, 0)
                            return next
                          })
                        }}
                        className={BTN_TOOL}
                      >
                        <Plus className="size-3.5" />
                        Add Row
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrPages((prev) => [...prev, createEmptyPrPageRows()])
                          setActivePrPage(prPagesLenRef.current)
                          tableInputRefs.current = []
                        }}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-md bg-info/10 px-2.5 text-xs font-medium text-info ring-1 ring-inset ring-info/25 transition hover:bg-info/15"
                      >
                        <FilePlus2 className="size-3.5" />
                        Add Page
                      </button>
                    </>
                  ) : null}
                </div>
              </header>
              <div className="bg-muted/40 p-4">
              {hasBrandViolations ? (
                <div
                  role="alert"
                  className="mb-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive"
                >
                  <div className="font-semibold">
                    Brand names and brand-specific models are not allowed in the Item Description.
                  </div>
                  <div className="mt-0.5 text-destructive/90">
                    Remove the text highlighted in red before submitting this request.
                  </div>
                  <ul className="mt-2 space-y-1">
                    {brandViolations.map((v) => (
                      <li key={`${v.page}-${v.row}`} className="flex flex-wrap items-baseline gap-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("pr")
                            setActivePrPage(v.page)
                          }}
                          className="font-medium underline underline-offset-2 hover:text-destructive/80"
                        >
                          {prPageCount > 1 ? `Page ${v.page + 1}, ` : ""}Row {v.page > 0 ? v.row : v.row + 1}
                        </button>
                        <span>:</span>
                        <span className="font-semibold">{Array.from(new Map(v.matches.map((m) => [m.text.toLowerCase(), m.text])).values()).map((t) => `"${t}"`).join(", ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {/* Table Container */}
              <div className="h-[720px] overflow-auto no-scrollbar">
                {activeTab === "pr" && prEnabled ? (
                  /* PR Form - Interactive */
                  <div className="border border-black relative min-h-[600px] p-4 max-w-2xl mx-auto bg-white text-black shadow-sm" style={{ fontFamily: 'Times New Roman, Times, serif' }}>
                    <div className="absolute right-2 top-2 text-xs font-semibold bg-white px-1">
                      {prPageCount > 0 ? `${activePrPage + 1} of ${prPageCount}` : "1 of 1"}
                    </div>
                    <h3 className="text-center text-lg font-semibold uppercase tracking-wide">Purchase Request</h3>
                    <div className="mt-2 flex justify-between text-xs font-semibold">
                      <span>LGU: <span className="underline">PROVINCIAL GOVERNMENT OF BATAAN</span></span>
                      <span className="pr-2">
                        FUND:{" "}
                        <span className="inline-block w-[140px] text-left">{formData.fund || "\u00A0"}</span>
                      </span>
                    </div>

                    <div className="mt-2 border border-black min-h-[500px] p-0 mb-1">
                      <div className="grid grid-cols-[120px_1fr_120px] text-xs font-semibold">
                        <div className="border-r border-black p-1 leading-tight">
                          Department:
                          {formData.department ? (
                            <span className="block text-[10px] leading-[1.1] wrap-break-word">{formData.department}</span>
                          ) : null}
                        </div>
                        <div className="p-1">PR No.: {prNo || ""}</div>
                        <div className="p-1 pl-2">Date:</div>
                      </div>
                      <div className="grid grid-cols-[120px_1fr_120px] border-b border-black text-xs font-semibold">
                        <div className="border-r border-black p-1">Section: {formData.section || ""}</div>
                        <div className="p-1">FPP: {formData.fpp || ""}</div>
                        <div className="p-1" />
                      </div>

                      <div className="grid grid-cols-[60px_60px_1fr_70px_80px_80px_32px] border-b border-black text-xs font-semibold text-center">
                        <div className="border-r border-black py-1">Item No.</div>
                        <div className="border-r border-black py-1">Unit</div>
                        <div className="border-r border-black py-1">Item Description</div>
                        <div className="border-r border-black py-1">Quantity</div>
                        <div className="border-r border-black py-1">Unit Cost</div>
                        <div className="border-r border-black py-1">Total Cost</div>
                        <div className="py-1">&nbsp;</div>
                      </div>

                      {tableRows.map((row, index) => {
                        const isTotalRow = index === tableRows.length - 1
                        const isCarryRow = activePrPage > 0 && index === 0
                        const qty = parseMoney(row.quantity)
                        const unitCost = parseMoney(row.unitCost)
                        const pastedLineTotal = parseMoney(row.totalCost)
                        const computedTotal = Number.isFinite(qty) && Number.isFinite(unitCost) ? qty * unitCost : NaN
                        const rowTotal = Number.isFinite(pastedLineTotal) ? pastedLineTotal : computedTotal
                        const totalText = Number.isFinite(rowTotal) ? `₱\u00A0${formatMoneyNumber(rowTotal)}` : ""
                        const autoItemNo = (() => {
                          if (isTotalRow || isCarryRow || !isPrItemRowFilled(row)) return ""

                          let count = 0
                          for (let p = 0; p < prPages.length; p++) {
                            const page = prPages[p]
                            const lastIdx = page.length - 1
                            const startIdx = p > 0 ? 1 : 0
                            const endExclusive = p === activePrPage ? index + 1 : lastIdx
                            const safeEnd = Math.min(lastIdx, Math.max(startIdx, endExclusive))
                            for (let r = startIdx; r < safeEnd; r++) {
                              if (isPrItemRowFilled(page[r])) count++
                            }
                            if (p === activePrPage) break
                          }

                          return count ? String(count) : ""
                        })()

                        const localAutoItemNo = (() => {
                          if (isTotalRow || isCarryRow || !isPrItemRowFilled(row)) return ""
                          return String(
                            tableRows
                              .slice(0, index + 1)
                              .filter((r, i) => {
                                if (i === tableRows.length - 1) return false
                                if (activePrPage > 0 && i === 0) return false
                                return isPrItemRowFilled(r)
                              }).length
                          )
                        })()

                        const storedItemNo = String(row.itemNo || "").trim()
                        const useGlobalAuto = isUpdateMode && storedItemNo && localAutoItemNo && storedItemNo === localAutoItemNo

                        const displayItemNo =
                          isTotalRow ? "" : storedItemNo ? (useGlobalAuto ? autoItemNo : storedItemNo) : autoItemNo

                        return (
                          <div
                            key={index}
                            className="grid grid-cols-[60px_60px_1fr_70px_80px_80px_32px] border-b border-black last:border-b-0"
                          >
                            <div className="border-r border-black min-h-5 flex items-center justify-center text-xs">
                              {isTotalRow || isCarryRow ? null : (
                                <input
                                  value={displayItemNo}
                                  onChange={(e) => handleTableChange(index, "itemNo", sanitizePrItemNo(e.target.value))}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData?.getData("text") || ""
                                    if (!txt.includes("\t") && !txt.includes("\n")) return
                                    e.preventDefault()
                                    handlePrTablePaste(index, 0, txt)
                                  }}
                                  ref={(el) => {
                                    tableInputRefs.current[index] = tableInputRefs.current[index] || []
                                    tableInputRefs.current[index][0] = el
                                  }}
                                  onKeyDown={(e) => handleTableArrowNav(e, index, 0)}
                                  className="h-full w-full bg-transparent text-xs text-center tabular-nums focus:outline-none"
                                />
                              )}
                            </div>

                            <div className="border-r border-black min-h-5 px-1">
                              {isTotalRow || isCarryRow ? null : (
                                <input
                                  value={row.unit}
                                  onChange={(e) => handleTableChange(index, "unit", e.target.value.replace(/[0-9]/g, ""))}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData?.getData("text") || ""
                                    if (!txt.includes("\t") && !txt.includes("\n")) return
                                    e.preventDefault()
                                    handlePrTablePaste(index, 1, txt)
                                  }}
                                  ref={(el) => {
                                    tableInputRefs.current[index] = tableInputRefs.current[index] || []
                                    tableInputRefs.current[index][1] = el
                                  }}
                                  onKeyDown={(e) => handleTableArrowNav(e, index, 1)}
                                  className="h-full w-full bg-transparent text-xs text-center focus:outline-none"
                                />
                              )}
                            </div>

                            <div
                              className={
                                isTotalRow
                                  ? "border-r border-black min-h-5 px-1 flex items-center justify-center font-semibold"
                                  : "border-r border-black min-h-5 px-1 font-semibold min-w-0"
                              }
                            >
                              {isTotalRow ? (
                                isLastPrPage ? "TOTAL" : "SUB-TOTAL"
                              ) : isCarryRow ? (
                                <div className="h-full w-full flex items-center justify-center text-xs font-semibold">BALANCED FORWARDED</div>
                              ) : (() => {
                                const rowBrandMatches = prEnabled ? brandMatchesByPage[activePrPage]?.[index] ?? [] : []
                                const hasBrand = rowBrandMatches.length > 0
                                const descText = String(row.description || "")
                                return (
                                <div className={hasBrand ? "relative -mx-1 px-1 bg-destructive/5" : "relative"}>
                                  {hasBrand ? (
                                    <div
                                      aria-hidden="true"
                                      className="pointer-events-none absolute inset-0 px-1 overflow-hidden whitespace-pre-wrap wrap-break-word text-xs text-left font-normal leading-tight text-black"
                                    >
                                      {splitByBrandMatches(descText, rowBrandMatches).map((seg, i) =>
                                        seg.flagged ? (
                                          <span
                                            key={i}
                                            className="text-red-600 bg-red-500/15 underline decoration-wavy decoration-red-500"
                                          >
                                            {seg.text}
                                          </span>
                                        ) : (
                                          <span key={i}>{seg.text}</span>
                                        )
                                      )}
                                      {descText.endsWith("\n") ? "​" : null}
                                    </div>
                                  ) : null}
                                <textarea
                                  rows={1}
                                  aria-invalid={hasBrand || undefined}
                                  title={
                                    hasBrand
                                      ? `Brand name not allowed: ${rowBrandMatches.map((m) => m.text).join(", ")}`
                                      : undefined
                                  }
                                  value={row.description}
                                  onChange={(e) => handleTableChange(index, "description", e.target.value)}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData?.getData("text") || ""
                                    if (!txt.includes("\t") && !txt.includes("\n")) return
                                    e.preventDefault()
                                    handlePrTablePaste(index, 2, txt)
                                  }}
                                  ref={(el) => {
                                    tableInputRefs.current[index] = tableInputRefs.current[index] || []
                                    tableInputRefs.current[index][2] = el
                                  }}
                                  onKeyDown={(e) => handleTableArrowNav(e, index, 2)}
                                  onInput={(e) => {
                                    const el = e.currentTarget
                                    el.style.height = "auto"
                                    el.style.height = `${el.scrollHeight}px`
                                  }}
                                  className={`relative w-full min-w-0 bg-transparent text-xs text-left font-normal leading-tight focus:outline-none resize-none wrap-break-word overflow-hidden ${
                                    hasBrand ? "text-transparent caret-black" : ""
                                  }`}
                                />
                                </div>
                                )
                              })()}
                            </div>

                            <div className="border-r border-black min-h-5 px-1">
                              {isTotalRow || isCarryRow ? null : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={row.quantity}
                                  onChange={(e) => handleTableChange(index, "quantity", e.target.value.replace(/[^0-9.,]/g, ""))}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData?.getData("text") || ""
                                    if (!txt.includes("\t") && !txt.includes("\n")) return
                                    e.preventDefault()
                                    handlePrTablePaste(index, 3, txt)
                                  }}
                                  ref={(el) => {
                                    tableInputRefs.current[index] = tableInputRefs.current[index] || []
                                    tableInputRefs.current[index][3] = el
                                  }}
                                  onKeyDown={(e) => handleTableArrowNav(e, index, 3)}
                                  className="h-full w-full bg-transparent text-xs text-center tabular-nums focus:outline-none"
                                />
                              )}
                            </div>

                            <div className="border-r border-black min-h-5 px-1">
                              {isTotalRow || isCarryRow ? null : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={row.unitCost}
                                  onChange={(e) => handleTableChange(index, "unitCost", e.target.value.replace(/[^0-9.,]/g, ""))}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData?.getData("text") || ""
                                    if (!txt.includes("\t") && !txt.includes("\n")) return
                                    e.preventDefault()
                                    handlePrTablePaste(index, 4, txt)
                                  }}
                                  onBlur={() => {
                                    const n = parseMoney(row.unitCost)
                                    if (Number.isFinite(n)) handleTableChange(index, "unitCost", formatMoneyNumber(n))
                                  }}
                                  ref={(el) => {
                                    tableInputRefs.current[index] = tableInputRefs.current[index] || []
                                    tableInputRefs.current[index][4] = el
                                  }}
                                  onKeyDown={(e) => handleTableArrowNav(e, index, 4)}
                                  className="h-full w-full bg-transparent text-xs text-center tabular-nums focus:outline-none"
                                />
                              )}
                            </div>

                            <div className="border-r border-black min-h-5 px-1 flex items-center justify-center text-xs tabular-nums text-black">
                              {isTotalRow ? (
                                isLastPrPage ? grandTotalText : pageSubTotalText
                              ) : isCarryRow ? (
                                balancedForwardedText
                              ) : row.totalCost ? (
                                <span className="text-black">₱&nbsp;{row.totalCost}</span>
                              ) : totalText ? (
                                <span className="text-black">{totalText}</span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={row.totalCost}
                                  onChange={(e) => handleTableChange(index, "totalCost", e.target.value.replace(/[^0-9.,-]/g, ""))}
                                  onPaste={(e) => {
                                    const txt = e.clipboardData?.getData("text") || ""
                                    if (!txt.includes("\t") && !txt.includes("\n")) return
                                    e.preventDefault()
                                    handlePrTablePaste(index, 5, txt)
                                  }}
                                  ref={(el) => {
                                    tableInputRefs.current[index] = tableInputRefs.current[index] || []
                                    tableInputRefs.current[index][5] = el
                                  }}
                                  onKeyDown={(e) => handleTableArrowNav(e, index, 5)}
                                  className="h-full w-full bg-transparent text-xs text-center tabular-nums focus:outline-none text-black"
                                />
                              )}
                            </div>

                            {/* Delete row button */}
                            <div className="min-h-5 flex items-center justify-center">
                              {!isTotalRow && !isCarryRow ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    deletePrRow(activePrPage, index)
                                  }}
                                  className="inline-flex items-center justify-center rounded bg-destructive px-1 text-[10px] font-semibold text-white hover:bg-destructive/90"
                                  title="Delete row"
                                >
                                  X
                                </button>
                              ) : null}
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className="grid grid-cols-[70px_1fr] gap-2 text-xs">
                      <div className="font-semibold">Purpose:</div>
                      <div className="min-h-12 whitespace-pre-wrap wrap-break-word">{formData.purpose || ""}</div>
                    </div>

                    <div className="border border-black p-0">
                      <div className="grid grid-cols-[80px_1fr_1fr_1fr] text-xs">
                        <div className="border-r border-black row-span-5 relative whitespace-nowrap p-0">
                          <div className="absolute bottom-0 left-1">
                            <div className="text-left">Signature:</div>
                            <div className="text-left">Printed Name:</div>
                            <div className="text-left">Designation</div>
                          </div>
                        </div>

                        <div className="border-r border-black py-1 text-center">Requested by:</div>
                        <div className="border-r border-black py-1 text-center">Cash Availability:</div>
                        <div className="py-1 text-center">Approved by:</div>

                        <div className="border-r border-black border-b border-black row-span-2 h-8" />
                        <div className="border-r border-black border-b border-black row-span-2 h-8" />
                        <div className="border-b border-black row-span-2 h-8" />

                        <div className="border-r border-black h-[18px] px-0.5 text-center text-[10px] font-semibold leading-[9px] flex items-center justify-center whitespace-normal wrap-break-word">
                          {prSignatories.requestedByName || deptHeadName}
                        </div>
                        <div className="border-r border-black h-[18px] px-0.5 text-center text-[10px] font-semibold leading-[9px] flex items-center justify-center whitespace-normal wrap-break-word">
                          {prSignatories.cashAvailabilityName}
                        </div>
                        <div className="h-[18px] px-0.5 text-center text-[10px] font-semibold leading-[9px] flex items-center justify-center whitespace-normal wrap-break-word">
                          {prSignatories.approvedByName}
                        </div>

                        <div className="border-r border-black h-[18px] px-0.5 text-center text-[10px] leading-[9px] flex items-center justify-center whitespace-normal wrap-break-word">
                          {prSignatories.requestedByDesignation || deptHeadDesignation}
                        </div>
                        <div className="border-r border-black h-[18px] px-0.5 text-center text-[10px] leading-[9px] flex items-center justify-center whitespace-normal wrap-break-word">
                          {prSignatories.cashAvailabilityDesignation}
                        </div>
                        <div className="h-[18px] px-0.5 text-center text-[10px] leading-[9px] flex items-center justify-center whitespace-normal wrap-break-word">
                          {prSignatories.approvedByDesignation}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : activeTab === "obr" && obrEnabled ? (
                  /* OBR Form - Outline only */
                  <div
                    className="border border-black relative min-h-[600px] p-4 max-w-2xl mx-auto bg-white text-black shadow-sm"
                    style={{ fontFamily: 'Times New Roman, Times, serif' }}
                  >
                    <div className="grid grid-cols-[80px_1fr_80px] items-center">
                      <div className="flex justify-center">
                        <img src="/images/bataan OBR LOGO.jpg" alt="Bataan" className="h-14 w-14 object-contain" />
                      </div>
                      <div className="text-center font-sans flex flex-col items-center gap-1">
                        <div className="text-[16px] font-semibold leading-tight">Republic of the Philippines</div>
                        <div className="text-[18px] font-semibold leading-tight">PROVINCIAL GOVERNMENT OF BATAAN</div>
                        <div className="text-[15px] font-semibold leading-tight">Balanga City, Bataan</div>
                      </div>
                      <div className="flex justify-center">
                        <img src="/images/1Bataan.jpg" alt="1Bataan" className="h-14 w-14 object-contain" />
                      </div>
                    </div>

                    <div className="mt-6 border border-black min-h-[500px] flex flex-col font-sans overflow-hidden">
                      <div className="flex-1 flex flex-col">
                        <div className="grid grid-cols-[1fr_200px] h-8 border-b-2 border-black">
                          <div className="flex items-center justify-center font-semibold">OBLIGATION REQUEST</div>
                          <div className="flex items-center px-2 text-xs border-l-2 border-black">
                            NO. {obrNoPrefix(formData.fund)}
                          </div>
                        </div>

                        <div className="grid grid-cols-[70px_1fr] h-7 border-b-2 border-black">
                          <div className="border-r-2 border-black px-2 flex items-center font-semibold text-sm">Payee</div>
                          <div className="px-2 flex items-center text-sm">PR</div>
                        </div>
                        <div className="grid grid-cols-[70px_1fr] h-7 border-b-2 border-black">
                          <div className="border-r-2 border-black px-2 flex items-center font-semibold text-sm">Office</div>
                          <div className="px-2 flex items-center text-sm">N/A</div>
                        </div>
                        <div className="grid grid-cols-[70px_1fr] h-7 border-b-2 border-black">
                          <div className="border-r-2 border-black px-2 flex items-center font-semibold text-sm">Address</div>
                          <div className="px-2 flex items-center text-sm">N/A</div>
                        </div>

                        <div className="grid grid-cols-[70px_1fr_70px_95px_95px] h-9 border-b-2 border-black">
                          <div className="border-r-2 border-black px-1 flex items-center justify-center text-[10px] leading-tight text-center font-semibold">
                            Responsibility
                            <br />
                            Center
                          </div>
                          <div className="border-r-2 border-black flex items-center justify-center font-semibold text-xs">PARTICULARS</div>
                          <div className="border-r-2 border-black flex items-center justify-center font-semibold text-xs">FPP</div>
                          <div className="border-r-2 border-black flex items-center justify-center font-semibold text-xs">Account Code</div>
                          <div className="flex items-center justify-center font-semibold text-xs">Amount</div>
                        </div>

                        <div className="grid grid-cols-[70px_1fr_70px_95px_95px] h-[260px] border-b-2 border-black">
                          <div className="border-r-2 border-black p-1 text-xs whitespace-pre-wrap break-words flex items-start justify-center text-center">{formData.responsibilityCenter || ""}</div>
                          <div className="border-r-2 border-black p-1 text-xs whitespace-pre-wrap break-words overflow-y-auto">{formData.purpose || ""}{formData.notes ? `\n\n${formData.notes}` : ""}</div>
                          <div className="border-r-2 border-black p-1 text-xs whitespace-pre-wrap break-words text-center">{formData.fpp || ""}</div>
                          <div className="border-r-2 border-black p-1 text-xs whitespace-pre-wrap break-words text-center">{formData.accountCode || ""}</div>
                          <div className="p-1 text-xs whitespace-pre-wrap break-words text-right">{formData.amount || ""}</div>
                        </div>

                        <div className="grid grid-cols-[70px_1fr_70px_95px_95px] h-7 border-b-2 border-black">
                          <div className="col-span-3" />
                          <div className="border-r-2 border-black flex items-center justify-end font-semibold text-sm pr-2">TOTAL</div>
                          <div className="p-1 text-xs tabular-nums text-right">{formData.amount || ""}</div>
                        </div>

                        <div className="grid grid-cols-2 border-b-2 border-black h-[170px]">
                          <div className="border-r-2 border-black">
                            <div className="grid grid-cols-[34px_1fr] h-full">
                              <div className="flex items-start justify-center pt-3">
                                <div className="border border-black w-6 h-6 flex items-center justify-center text-xs">A.</div>
                              </div>
                              <div className="p-2">
                                <div className="font-semibold text-sm">CERTIFIED</div>
                                <div className="mt-2 grid grid-cols-[34px_1fr] gap-y-3 text-[11px] leading-snug">
                                  <div className="flex items-start justify-center">
                                    <div className="border border-black w-5 h-5 flex items-center justify-center text-xs">✓</div>
                                  </div>
                                  <div>Charges to appropriation/allotment necessary,lawful and under my direct supervision.</div>
                                  <div className="flex items-start justify-center">
                                    <div className="border border-black w-5 h-5 flex items-center justify-center text-xs">✓</div>
                                  </div>
                                  <div>Supporting documents valid, proper and legal.</div>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div>
                            <div className="grid grid-cols-[34px_1fr] h-full">
                              <div className="flex items-start justify-center pt-3">
                                <div className="border border-black w-6 h-6 flex items-center justify-center text-xs">B.</div>
                              </div>
                              <div className="p-2">
                                <div className="font-semibold text-sm">CERTIFIED</div>
                                <div className="mt-2 text-[11px] leading-snug ml-[18px]">Existence of available appropriation.</div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="grid grid-cols-[110px_1fr_110px_1fr] h-10">
                            <div className="px-1.5 pt-4 border-r-2 border-black text-xs">Signature</div>
                            <div className="border-r-2 border-black" />
                            <div className="px-1.5 pt-4 border-r-2 border-black text-xs">Signature</div>
                            <div />
                          </div>
                          <div className="grid grid-cols-[110px_1fr_110px_1fr] h-10 border-t-2 border-black">
                            <div className="p-1.5 border-r-2 border-black text-xs">Printed Name</div>
                            <div className="h-full w-full border-r-2 border-black px-1 py-0 text-center font-semibold text-[11px] leading-tight flex items-center justify-center">
                              {obrReps.leftName}
                            </div>
                            <div className="p-1.5 border-r-2 border-black text-xs">Printed Name</div>
                            <div className="h-full w-full px-1 py-0 text-center font-semibold text-[11px] leading-tight flex items-center justify-center">
                              {obrReps.rightName}
                            </div>
                          </div>
                          <div className="grid grid-cols-[110px_1fr_110px_1fr] h-16 border-t-2 border-black">
                            <div className="p-1.5 border-r-2 border-black text-xs">Position</div>
                            <div className="p-1 text-center border-r-2 border-black pb-1 flex flex-col items-center justify-between">
                              <div className="text-[11px] leading-tight text-center border-b border-black w-full pb-0.5">
                                {obrReps.leftPosition}
                              </div>
                              <div className="text-[10px] text-black leading-[12px] text-center">
                                <div>Head Requesting Office/Authorized</div>
                                <div>Representative</div>
                              </div>
                            </div>
                            <div className="p-1.5 border-r-2 border-black text-xs">Position</div>
                            <div className="p-1 text-center pb-1 flex flex-col items-center justify-between">
                              <div className="text-[11px] leading-tight text-center border-b border-black w-full pb-0.5">
                                {obrReps.rightPosition}
                              </div>
                              <div className="text-[10px] text-black leading-[12px] text-center">
                                <div>Head, Budget Unit/Authorized</div>
                                <div>Representative</div>
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-[110px_1fr_110px_1fr] h-6 border-t-2 border-black">
                            <div className="p-1.5 border-r-2 border-black text-xs">Date</div>
                            <div className="border-r-2 border-black" />
                            <div className="p-1.5 border-r-2 border-black text-xs">Date</div>
                            <div />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="mt-1 grid grid-cols-[110px_1fr_110px_1fr] font-sans text-[10px] text-black">
                      <div />
                      <div />
                      <div />
                      <div className="pl-1">
                        Prepared by: {preparedByName ? <span className="underline">{formatPreparedByLabel(preparedByName, formData.department)}</span> : "____________________"}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
              </div>
            </section>
          </div>

          {/* Right Panel - Documents & Signatories */}
          <aside className="hidden w-72 shrink-0 space-y-5 overflow-y-auto border-l border-border bg-card p-4 md:block">
            {/* Documents to include */}
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Documents to include
              </div>
              <div className="space-y-2">
                <DocToggle
                  label="Purchase Request (PR)"
                  description="Itemized list of goods / services"
                  checked={prEnabled}
                  onToggle={() => {
                    setPrEnabled((prev) => {
                      const next = !prev
                      if (!next && !obrEnabled) return true
                      if (next) setActiveTab("pr")
                      else if (activeTab === "pr" && obrEnabled) setActiveTab("obr")
                      return next
                    })
                  }}
                />
                <DocToggle
                  label="Obligation Request (OBR)"
                  description="Budget obligation details"
                  checked={obrEnabled}
                  onToggle={() => {
                    setObrEnabled((prev) => {
                      const next = !prev
                      if (!next && !prEnabled) return true
                      if (next) setActiveTab("obr")
                      else if (activeTab === "obr" && prEnabled) setActiveTab("pr")
                      return next
                    })
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">At least one document must be included.</p>
            </div>

            {/* PR Signatories */}
            {activeTab === "pr" && prEnabled ? (
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  PR Signatories
                </div>
                <div className="space-y-3">
                  <SignatoryCard
                    title="Requested by"
                    name={prSignatories.requestedByName || deptHeadName}
                    designation={prSignatories.requestedByDesignation || deptHeadDesignation}
                    onNameChange={(v) => setPrSignatories((prev) => ({ ...prev, requestedByName: v }))}
                    onDesignationChange={(v) => setPrSignatories((prev) => ({ ...prev, requestedByDesignation: v }))}
                  />
                  <SignatoryCard
                    title="Cash Availability"
                    name={prSignatories.cashAvailabilityName}
                    designation={prSignatories.cashAvailabilityDesignation}
                    onNameChange={(v) => setPrSignatories((prev) => ({ ...prev, cashAvailabilityName: v }))}
                    onDesignationChange={(v) => setPrSignatories((prev) => ({ ...prev, cashAvailabilityDesignation: v }))}
                  />
                  <SignatoryCard
                    title="Approved by"
                    name={prSignatories.approvedByName}
                    designation={prSignatories.approvedByDesignation}
                    onNameChange={(v) => setPrSignatories((prev) => ({ ...prev, approvedByName: v }))}
                    onDesignationChange={(v) => setPrSignatories((prev) => ({ ...prev, approvedByDesignation: v }))}
                  />
                </div>
              </div>
            ) : null}

            {/* OBR Signatories */}
            {activeTab === "obr" && obrEnabled ? (
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  OBR Signatories
                </div>
                <div className="space-y-3">
                  <SignatoryCard
                    title="Head, Requesting Office"
                    name={obrReps.leftName}
                    designation={obrReps.leftPosition}
                    onNameChange={(v) => setObrReps((prev) => ({ ...prev, leftName: v }))}
                    onDesignationChange={(v) => setObrReps((prev) => ({ ...prev, leftPosition: v }))}
                  />
                  <SignatoryCard
                    title="Head, Budget Unit"
                    name={obrReps.rightName}
                    designation={obrReps.rightPosition}
                    onNameChange={(v) => setObrReps((prev) => ({ ...prev, rightName: v }))}
                    onDesignationChange={(v) => setObrReps((prev) => ({ ...prev, rightPosition: v }))}
                  />
                </div>
              </div>
            ) : null}
          </aside>

        </div>{/* end flex row */}

        {/* Footer */}
        <div className="flex flex-col gap-2 border-t border-border bg-card px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {!isUpdateMode ? (
              <>
                <button
                  type="button"
                  onClick={saveDraft}
                  className={BTN_OUTLINE}
                >
                  <Save className="size-4" />
                  Save Draft
                </button>
                {hasDraft ? (
                  <button
                    type="button"
                    onClick={clearDraft}
                    className={`${BTN_OUTLINE} text-muted-foreground hover:text-destructive`}
                  >
                    <Trash2 className="size-4" />
                    Clear Draft
                  </button>
                ) : null}
              </>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2">
            {hasBrandViolations ? (
              <span className="mr-1 text-xs font-medium text-destructive">
                Remove brand names to {isUpdateMode ? "update" : "submit"}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className={BTN_OUTLINE}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const missing = getMissingDetails()
                if (missing.length) {
                  setSubmitError(`Required: ${missing.join(", ")}`)
                  return
                }
                if (hasBrandViolations) {
                  const first = brandViolations[0]
                  setActiveTab("pr")
                  setActivePrPage(first.page)
                  setSubmitError(
                    "Brand names and brand-specific models are not allowed in the Item Description. Remove the highlighted text before submitting."
                  )
                  return
                }
                setSubmitError(null)

                const payload: NewRequestPayload = {
                  ...formData,
                  section: formData.section.trim() ? formData.section.trim() : "N/A",
                  driveLink: formData.driveLink.trim() ? formData.driveLink.trim() : "N/A",
                  requestedByName: prSignatories.requestedByName || deptHeadName,
                  requestedByDesignation: prSignatories.requestedByDesignation || deptHeadDesignation,
                  cashAvailabilityName: prSignatories.cashAvailabilityName || DEFAULT_CASH_AVAILABILITY_NAME,
                  cashAvailabilityDesignation:
                    prSignatories.cashAvailabilityDesignation || DEFAULT_CASH_AVAILABILITY_DESIGNATION,
                  approvedByName: prSignatories.approvedByName || DEFAULT_APPROVED_BY_NAME,
                  approvedByDesignation: prSignatories.approvedByDesignation || DEFAULT_APPROVED_BY_DESIGNATION,
                  certifiedAName: obrReps.leftName,
                  certifiedAPosition: obrReps.leftPosition,
                  certifiedBName: obrReps.rightName || DEFAULT_BUDGET_UNIT_NAME,
                  certifiedBPosition: obrReps.rightPosition || DEFAULT_BUDGET_UNIT_POSITION,
                  prItems: (() => {
                    const perPageItems = prPages.map((page, pageIndex) =>
                      page
                        .slice(pageIndex > 0 ? 1 : 0, page.length - 1)
                        .filter((r) => [r.unit, r.description, r.quantity, r.unitCost, r.totalCost].some((v) => String(v || "").trim()))
                    )

                    let globalIdx = 0
                    const flat: Array<{
                      itemNo: string
                      unit: string
                      description: string
                      quantity: string
                      unitCost: string
                      totalCost: string
                    }> = []

                    for (let p = 0; p < perPageItems.length; p++) {
                      const pageRows = perPageItems[p]
                      for (const r of pageRows) {
                        globalIdx++
                        flat.push({
                          itemNo: String(r.itemNo || "").trim() ? String(r.itemNo) : String(globalIdx),
                          unit: String(r.unit || ""),
                          description: String(r.description || ""),
                          quantity: String(r.quantity || ""),
                          unitCost: String(r.unitCost || ""),
                          totalCost: String(r.totalCost || ""),
                        })
                      }

                      if (p < perPageItems.length - 1) {
                        flat.push({
                          itemNo: "",
                          unit: "",
                          description: PR_PAGE_BREAK_MARKER,
                          quantity: "",
                          unitCost: "",
                          totalCost: "",
                        })
                      }
                    }

                    return flat
                  })(),
                  prEnabled,
                  obrEnabled,
                }

                setPendingSubmitPayload(payload)
                setConfirmSubmitOpen(true)
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-info px-4 text-sm font-medium text-info-foreground shadow-xs transition hover:bg-info/90"
            >
              <Send className="size-4" />
              {submitLabel}
            </button>
          </div>
        </div>

        {confirmSubmitOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.currentTarget === e.target) {
                setConfirmSubmitOpen(false)
                setPendingSubmitPayload(null)
              }
            }}
          >
            <div className="w-full max-w-md overflow-hidden rounded-lg border border-border bg-card shadow-lg">
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                <div className="text-base font-semibold text-foreground">
                  {submitLabel === "Update" ? "Confirm Update" : "Confirm Submit Request"}
                </div>
              </div>
              <div className="px-5 py-4 text-sm text-foreground/80 space-y-3">
                <p>
                  Are you sure you want to {submitLabel === "Update" ? "update" : "submit"} this request?
                </p>
                {pendingSubmitPayload && (
                  <div className="rounded-lg border border-border bg-muted/60 p-3.5 text-xs text-muted-foreground space-y-1.5">
                    <div className="flex justify-between">
                      <span className="font-semibold text-foreground/80">Department:</span>
                      <span className="text-foreground font-medium">{pendingSubmitPayload.department || "N/A"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-semibold text-foreground/80">Amount:</span>
                      <span className="text-info font-semibold">{pendingSubmitPayload.amount || "N/A"}</span>
                    </div>
                    {pendingSubmitPayload.purpose && (
                      <div className="pt-1 border-t border-border/60 text-muted-foreground">
                        <span className="font-semibold text-foreground/80">Purpose:</span>{" "}
                        <span className="line-clamp-2">{pendingSubmitPayload.purpose}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/50 px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSubmitOpen(false)
                    setPendingSubmitPayload(null)
                  }}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const payload = pendingSubmitPayload
                    setConfirmSubmitOpen(false)
                    setPendingSubmitPayload(null)
                    if (!payload) return
                    onSubmit?.(payload)
                  }}
                  className="inline-flex h-9 items-center justify-center rounded bg-info/10 px-4 text-sm font-medium text-info transition hover:bg-info/15 ring-1 ring-inset ring-info/25"
                >
                  {submitLabel === "Update" ? "Confirm Update" : "Confirm & Submit"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}