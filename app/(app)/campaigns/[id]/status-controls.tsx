"use client"

import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { updateCampaignStatus, deleteCampaignAction } from "../actions"

export function StatusControls({
  id,
  status,
}: {
  id: number
  status: "draft" | "active" | "closed"
}) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const change = (s: "draft" | "active" | "closed") => {
    startTransition(async () => {
      const res = await updateCampaignStatus(id, s)
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã cập nhật")
        router.refresh()
      }
    })
  }

  const del = () => {
    if (!confirm("Xoá đợt kiểm kê này? Dữ liệu kiểm kê sẽ mất.")) return
    startTransition(async () => {
      const res = await deleteCampaignAction(id)
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã xoá")
        router.push("/campaigns")
      }
    })
  }

  return (
    <div className="flex items-center gap-2">
      {status === "draft" && (
        <Button size="sm" onClick={() => change("active")} disabled={pending}>
          Bắt đầu
        </Button>
      )}
      {status === "active" && (
        <Button size="sm" variant="secondary" onClick={() => change("closed")} disabled={pending}>
          Đóng đợt
        </Button>
      )}
      {status === "closed" && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => change("active")}
          disabled={pending}
        >
          Mở lại
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        className="text-destructive hover:text-destructive"
        onClick={del}
        disabled={pending}
      >
        Xoá
      </Button>
    </div>
  )
}
