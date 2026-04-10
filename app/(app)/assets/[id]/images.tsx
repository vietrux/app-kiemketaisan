"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { Trash2, Upload } from "lucide-react"
import Image from "next/image"
import {
  requestAssetImageUpload,
  finalizeAssetImage,
  deleteAssetImage,
} from "../actions"

type Img = {
  id: number
  objectKey: string
  sortOrder: number
}

export function AssetImages({
  assetId,
  initial,
  isAdmin,
}: {
  assetId: number
  initial: Img[]
  isAdmin: boolean
}) {
  const [images, setImages] = useState<Img[]>(initial)
  const [uploading, setUploading] = useState(false)
  const [_, startTransition] = useTransition()

  const handleFiles = async (files: FileList) => {
    if (files.length === 0) return
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          toast.error(`Bỏ qua ${file.name}: không phải ảnh`)
          continue
        }
        const presign = await requestAssetImageUpload({
          assetId,
          filename: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        })
        if (!presign.ok || !presign.data) {
          toast.error(presign.ok ? "Lỗi" : presign.error)
          continue
        }
        const put = await fetch(presign.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        })
        if (!put.ok) {
          toast.error(`Upload thất bại: ${file.name}`)
          continue
        }
        const fin = await finalizeAssetImage({
          assetId,
          key: presign.data.key,
        })
        if (!fin.ok || !fin.data) {
          toast.error(fin.ok ? "Lỗi xử lý ảnh" : fin.error)
          continue
        }
        setImages((prev) => [
          {
            id: fin.data!.id,
            objectKey: presign.data!.key,
            sortOrder: prev.length,
          },
          ...prev,
        ])
      }
      toast.success("Upload xong")
    } finally {
      setUploading(false)
    }
  }

  const onDelete = (id: number) => {
    if (!confirm("Xoá ảnh này?")) return
    startTransition(async () => {
      const res = await deleteAssetImage(id)
      if (!res.ok) toast.error(res.error)
      else {
        setImages((prev) => prev.filter((i) => i.id !== id))
        toast.success("Đã xoá")
      }
    })
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Hình ảnh ({images.length})</CardTitle>
        {isAdmin && (
          <div>
            <input
              id="file-upload"
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                if (e.target.files) handleFiles(e.target.files)
                e.target.value = ""
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={uploading}
              onClick={() => document.getElementById("file-upload")?.click()}
            >
              <Upload className="h-3.5 w-3.5 mr-1" />
              {uploading ? "Đang tải..." : "Tải ảnh lên"}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {images.length === 0 ? (
          <div className="text-sm text-muted-foreground py-6 text-center">
            Chưa có ảnh nào
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {images.map((img) => (
              <div key={img.id} className="relative group">
                <div className="aspect-square rounded-md overflow-hidden border bg-muted">
                  <Image
                    src={`/api/img/${img.objectKey}`}
                    alt=""
                    width={400}
                    height={400}
                    unoptimized
                    className="object-cover w-full h-full"
                  />
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-md p-1 opacity-0 group-hover:opacity-100 transition"
                    onClick={() => onDelete(img.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
