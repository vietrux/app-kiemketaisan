"use client"

import { useEffect, useRef, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { FileUp, QrCode, PackagePlus, Trash2 } from "lucide-react"
import Papa from "papaparse"
import {
  importAssetsCsv,
  createBulkEmptyAssetsAction,
  bulkDeleteAssetsAction,
} from "./actions"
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
    const sync = () => setChecked(getSelected().has(id))
    sync()
    window.addEventListener("lhkk:selection-change", sync)
    return () => window.removeEventListener("lhkk:selection-change", sync)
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

export function SelectAllCheckbox({ ids }: { ids: number[] }) {
  const [state, setState] = useState<"none" | "some" | "all">("none")
  useEffect(() => {
    const sync = () => {
      const s = getSelected()
      const matched = ids.filter((i) => s.has(i)).length
      setState(matched === 0 ? "none" : matched === ids.length ? "all" : "some")
    }
    sync()
    window.addEventListener("lhkk:selection-change", sync)
    return () => window.removeEventListener("lhkk:selection-change", sync)
  }, [ids])
  if (ids.length === 0) return null
  const onClick = () => {
    const s = getSelected()
    if (state === "all") ids.forEach((i) => s.delete(i))
    else ids.forEach((i) => s.add(i))
    window.dispatchEvent(new CustomEvent("lhkk:selection-change"))
  }
  return (
    <Checkbox
      aria-label="Chọn tất cả"
      checked={state === "all" ? true : state === "some" ? "indeterminate" : false}
      onCheckedChange={onClick}
    />
  )
}

// Button that selects all empty-slot assets currently visible on the page.
export function SelectAllEmptyButton({ emptyIds }: { emptyIds: number[] }) {
  if (emptyIds.length === 0) return null
  const onClick = () => {
    const s = getSelected()
    emptyIds.forEach((i) => s.add(i))
    window.dispatchEvent(new CustomEvent("lhkk:selection-change"))
    toast.success(`Đã chọn ${emptyIds.length} slot trống`)
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick}>
      Chọn tất cả slot trống ({emptyIds.length})
    </Button>
  )
}

export function BulkBar() {
  const [count, setCount] = useState(0)
  const [pending, setPending] = useState(false)
  const router = useRouter()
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
    window.location.reload()
  }
  const onDelete = async () => {
    if (!confirm(`Xoá ${count} tài sản đã chọn? Hành động không thể hoàn tác.`)) return
    setPending(true)
    try {
      const ids = Array.from(getSelected())
      const res = await bulkDeleteAssetsAction(ids)
      if (!res.ok) {
        toast.error(res.error)
      } else {
        const { deleted, skipped } = res.data!
        toast.success(
          `Đã xoá ${deleted}${skipped ? `, bỏ qua ${skipped} (không có quyền)` : ""}`
        )
        getSelected().clear()
        window.dispatchEvent(new CustomEvent("lhkk:selection-change"))
        router.refresh()
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex items-center gap-2 mb-2 p-2 border rounded-md bg-accent/40 flex-wrap">
      <span className="text-sm font-medium">Đã chọn {count}</span>
      <Button type="button" size="sm" onClick={onPrint}>
        <QrCode className="h-3.5 w-3.5 mr-1" />
        In mã QR
      </Button>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        onClick={onDelete}
        disabled={pending}
      >
        <Trash2 className="h-3.5 w-3.5 mr-1" />
        Xoá đã chọn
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
        code: r.code ?? r["Mã tài sản"] ?? r["Mã sp"] ?? r["Mã"] ?? r["ma"] ?? "",
        name: r.name ?? r["Tên TS/CCDC"] ?? r["Tên"] ?? r["ten"] ?? "",
        category: r.category ?? r["Nhóm"] ?? r["nhom"] ?? "",
        defaultLocation: r.defaultLocation ?? r["Vị trí chi tiết"] ?? r["vitri"] ?? "",
        purchaseDate: r.purchaseDate ?? r["Ngày nhập"] ?? r["Ngày mua"] ?? "",
        origin: r.origin ?? r["Xuất xứ"] ?? r["xuatxu"] ?? "",
        originalValue: r.originalValue ?? r["Giá cả"] ?? r["Giá gốc"] ?? r["giagoc"] ?? "",
        notes: r.notes ?? r["Ghi chú"] ?? "",
        userName: r.userName ?? r["Người sử dụng"] ?? "",
        department: r.department ?? r["Phòng ban"] ?? r["Phòng ban sử dụng"] ?? "",
        location: r.location ?? r["Vị trí"] ?? "",
        usageStatus: r.usageStatus ?? r["Tình trạng sử dụng"] ?? r["Tình trạng"] ?? "",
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
            Các cột hỗ trợ: <code>Mã tài sản</code>, <code>Tên TS/CCDC</code>,{" "}
            <code>Người sử dụng</code>, <code>Phòng ban</code>, <code>Vị trí</code>,{" "}
            <code>Tình trạng sử dụng</code>, <code>Nhóm</code>, <code>Ngày nhập</code>,{" "}
            <code>Xuất xứ</code>, <code>Giá cả</code>, <code>Ghi chú</code>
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

export function BulkEmptySlotButton() {
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState("10")
  const [prefix, setPrefix] = useState("TS-HC-2026-")
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  const submit = async () => {
    const n = Number(count)
    if (!Number.isFinite(n) || n <= 0 || n > 500) {
      toast.error("Số lượng phải từ 1 đến 500")
      return
    }
    setBusy(true)
    try {
      const res = await createBulkEmptyAssetsAction({ count: n, prefix })
      if (!res.ok) {
        toast.error(res.error)
      } else {
        toast.success(
          `Đã tạo ${res.data?.created} slot trống (${res.data?.firstCode} → ${res.data?.lastCode})`
        )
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
          <PackagePlus className="h-4 w-4 mr-1" />
          Tạo slot trống
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tạo nhiều slot tài sản trống</DialogTitle>
          <DialogDescription>
            Hệ thống sẽ tự sinh mã theo prefix. Kiểm kê viên có thể mở từng slot
            để điền thông tin sau.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="bulk-prefix">Prefix mã</Label>
            <Input
              id="bulk-prefix"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="TS-HC-2026-"
              disabled={busy}
            />
          </div>
          <div>
            <Label htmlFor="bulk-count">Số lượng</Label>
            <Input
              id="bulk-count"
              type="number"
              min="1"
              max="500"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              disabled={busy}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Ví dụ: prefix <code>TS-HC-2026-</code> + số lượng 10 ⇒{" "}
            <code>TS-HC-2026-000001</code> đến <code>TS-HC-2026-000010</code>
            (tự nhảy tiếp sau mã lớn nhất hiện có).
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Đang tạo..." : "Tạo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
