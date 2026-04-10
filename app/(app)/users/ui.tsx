"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { Plus, KeyRound, Trash2 } from "lucide-react"
import { createUserAction, resetUserPin, deleteUserAction } from "./actions"

export function NewUserDialog() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [role, setRole] = useState<"admin" | "mod">("mod")
  const [pin, setPin] = useState("")
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      const res = await createUserAction({ name, role, pin })
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã tạo người dùng")
        setOpen(false)
        setName("")
        setPin("")
        router.refresh()
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4 mr-1" />
          Thêm người dùng
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm người dùng mới</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="u-name">Tên</Label>
            <Input
              id="u-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Vai trò</Label>
            <Select value={role} onValueChange={(v) => setRole(v as "admin" | "mod")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Quản trị</SelectItem>
                <SelectItem value="mod">Kiểm kê viên</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="u-pin">PIN (4-6 chữ số)</Label>
            <Input
              id="u-pin"
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Đang tạo..." : "Tạo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function UserActions({ id, name }: { id: number; name: string }) {
  const [resetOpen, setResetOpen] = useState(false)
  const [newPin, setNewPin] = useState("")
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const doReset = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      const res = await resetUserPin({ id, pin: newPin })
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã đổi PIN")
        setResetOpen(false)
        setNewPin("")
      }
    })
  }
  const doDelete = () => {
    if (!confirm(`Xoá người dùng "${name}"?`)) return
    startTransition(async () => {
      const res = await deleteUserAction(id)
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã xoá")
        router.refresh()
      }
    })
  }

  return (
    <div className="flex items-center gap-2">
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline">
            <KeyRound className="h-3.5 w-3.5 mr-1" />
            Đổi PIN
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Đổi PIN cho {name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={doReset} className="space-y-4">
            <div className="space-y-2">
              <Label>PIN mới</Label>
              <Input
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "..." : "Lưu"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Button
        size="sm"
        variant="outline"
        className="text-destructive hover:text-destructive"
        onClick={doDelete}
        disabled={pending}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}
