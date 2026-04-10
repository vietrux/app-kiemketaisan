"use client"

import { useEffect, useRef, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { FileUp, QrCode } from "lucide-react"
import Papa from "papaparse"
import { importAssetsCsv } from "./actions"
import { useRouter } from "next/navigation"

// Simple shared store via window for bulk select (server page has no state)
const SELECTED_KEY = "__lhkk_selected_assets"
function getSelected(): Set<number> {
  if (typeof window === "undefined") return new Set()
  const w = window as unknown as { [SELECTED_KEY]?: Set<number> }
  if (!w[SELECTED_KEY]) w[SELECTED_KEY] = new Set()
  return w[SELECTED_KEY]!
}

export function AssetRowCheckbox({ id }: { id: number }) {
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    setChecked(getSelected().has(id))
  }, [id])
  return (
    <Checkbox
      checked={checked}
      onCheckedChange={(v) => {
        const s = getSelected()
        if (v) s.add(id)
        else s.delete(id)
        setChecked(!!v)
        window.dispatchEvent(new CustomEvent("lhkk:selection-change"))
      }}
    />
  )
}

export function BulkBar() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const h = () => setCount(getSelected().size)
    h()
    window.addEventListener("lhkk:selection-change", h)
    return () => window.removeEventListener("lhkk:selection-change", h)
  }, [])
  if (count === 0) return null
  const onPrint = () => {
    const ids = Array.from(getSelected()).join(",")
    window.location.href = `/assets/print-qr?ids=${ids}`
  }
  const onClear = () => {
    getSelected().clear()
    window.dispatchEvent(new CustomEvent("lhkk:selection-change"))
    // reload to reset checkboxes
    window.location.reload()
  }
  return (
    <div className="flex items-center gap-3 mb-2 p-2 border rounded-md bg-accent/40">
      <span className="text-sm font-medium">Đã chọn {count}</span>
      <Button type="button" size="sm" onClick={onPrint}>
        <QrCode className="h-3.5 w-3.5 mr-1" />
        In mã QR
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onClear}>
        Bỏ chọn
      </Button>
    </div>
  )
}

export function ImportCsvButton() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  const handleFile = async (file: File) => {
    setBusy(true)
    try {
      const text = await file.text()
      const parsed = Papa.parse(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() })
      if (parsed.errors.length) {
        toast.error("Lỗi đọc CSV: " + parsed.errors[0].message)
        return
      }
      const rows = (parsed.data as Record<string, string>[]).map((r) => ({
        code: r.code ?? r["Mã"] ?? r["ma"] ?? "",
        name: r.name ?? r["Tên"] ?? r["ten"] ?? "",
        category: r.category ?? r["Nhóm"] ?? r["nhom"] ?? "",
        defaultLocation: r.defaultLocation ?? r["Vị trí"] ?? r["vitri"] ?? "",
        purchaseDate: r.purchaseDate ?? r["Ngày mua"] ?? "",
        originalValue: r.originalValue ?? r["Giá gốc"] ?? r["giagoc"] ?? "",
        notes: r.notes ?? r["Ghi chú"] ?? "",
      }))
      const res = await importAssetsCsv({ rows })
      if (!res.ok) {
        toast.error(res.error)
      } else {
        toast.success(
          `Đã nhập ${res.data?.inserted} tài sản, bỏ qua ${res.data?.skipped} (trùng mã)`
        )
        if (res.data?.errors.length) {
          console.warn("CSV import errors:", res.data.errors)
        }
        setOpen(false)
        router.refresh()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileUp className="h-4 w-4 mr-1" />
          Nhập CSV
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nhập danh sách tài sản từ CSV</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Các cột hỗ trợ: <code>code</code>, <code>name</code>, <code>category</code>,{" "}
            <code>defaultLocation</code>, <code>purchaseDate</code>,{" "}
            <code>originalValue</code>, <code>notes</code>
          </p>
          <div>
            <Label htmlFor="csv-file">Chọn file CSV</Label>
            <Input
              id="csv-file"
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) handleFile(f)
              }}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
