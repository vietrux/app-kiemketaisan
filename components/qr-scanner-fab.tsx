"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { ScanLine, X } from "lucide-react"
import { toast } from "sonner"

/**
 * Floating QR scan button, visible on all authed pages.
 * Tap to open a bottom sheet with live camera; decoded value is parsed
 * as either a full URL, a path, or a bare token, then navigates to /a/<token>.
 */
export function QrScannerFab() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null)
  const decodedRef = useRef(false)
  const regionId = "qr-scanner-region"

  // Hide on scan landing pages (already at the target) and on the scan form itself.
  const hidden =
    pathname?.startsWith("/a/") || pathname === "/login" || !pathname

  // Idempotent stop + clear. Safe to call multiple times / on half-started scanner.
  const stopScanner = async () => {
    const inst = scannerRef.current
    scannerRef.current = null
    if (!inst) return
    try {
      // Only stop if it is actually scanning. 2 = SCANNING, 1 = PAUSED in lib enum.
      const state =
        (inst as unknown as { getState?: () => number }).getState?.() ?? 0
      if (state === 2 || state === 1) {
        await inst.stop()
      }
    } catch {
      /* ignore */
    }
    try {
      inst.clear()
    } catch {
      /* ignore */
    }
  }

  // Parse decoded text into a token, then navigate.
  const handleDecoded = (text: string) => {
    const token = extractToken(text)
    if (!token) {
      toast.error("Mã QR không hợp lệ")
      return false
    }
    router.push(`/a/${token}`)
    setOpen(false)
    return true
  }

  // Start / stop camera when sheet opens / closes.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    decodedRef.current = false
    setError(null)
    setStarting(true)
    ;(async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode")
        if (cancelled) return
        const instance = new Html5Qrcode(regionId, { verbose: false })
        scannerRef.current = instance
        await instance.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: (vw, vh) => {
              const edge = Math.floor(Math.min(vw, vh) * 0.7)
              return { width: edge, height: edge }
            },
            aspectRatio: 1,
          },
          async (decoded) => {
            if (decodedRef.current) return
            decodedRef.current = true
            // Stop camera first so no further frames fire, then navigate.
            await stopScanner()
            handleDecoded(decoded)
          },
          () => {
            // silent per-frame decode failures
          }
        )
        if (cancelled) {
          await stopScanner()
          return
        }
        setStarting(false)
      } catch (e) {
        setStarting(false)
        // If start() threw, the instance may still be half-initialised; clean it up.
        await stopScanner()
        const msg = e instanceof Error ? e.message : "Không thể mở camera"
        setError(
          msg.toLowerCase().includes("permission") ||
            msg.toLowerCase().includes("denied") ||
            msg.toLowerCase().includes("notallowed")
            ? "Bạn chưa cấp quyền camera. Mở cài đặt trình duyệt để cho phép."
            : msg
        )
      }
    })()
    return () => {
      cancelled = true
      // Fire-and-forget: cleanup is idempotent, safe if already stopped.
      void stopScanner()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (hidden) return null

  return (
    <>
      {/* Floating action button — always visible on authed pages */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Quét mã QR"
        className="fixed right-4 bottom-4 z-40 h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform sm:h-16 sm:w-auto sm:px-5 sm:gap-2"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0)",
          bottom: "calc(1rem + env(safe-area-inset-bottom, 0))",
        }}
      >
        <ScanLine className="h-6 w-6" />
        <span className="hidden sm:inline font-medium">Quét QR</span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="h-[92vh] sm:max-w-md sm:mx-auto sm:rounded-t-2xl p-0 flex flex-col"
        >
          <SheetHeader className="px-4 pt-4 pb-2">
            <SheetTitle className="flex items-center gap-2">
              <ScanLine className="h-5 w-5" /> Quét mã QR tài sản
            </SheetTitle>
            <SheetDescription>
              Đưa mã QR vào khung vuông. App sẽ tự nhận diện và mở trang kiểm kê.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-auto px-4 pb-4 space-y-4">
            <div className="relative rounded-xl overflow-hidden bg-black aspect-square">
              <div id={regionId} className="w-full h-full" />
              {starting && (
                <div className="absolute inset-0 flex items-center justify-center text-white text-sm">
                  Đang mở camera...
                </div>
              )}
              {error && (
                <div className="absolute inset-0 flex items-center justify-center text-white text-sm text-center p-4 bg-black/80">
                  {error}
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4 mr-1" />
              Đóng
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

/**
 * Extract a 12-char-ish token from whatever the QR decodes to.
 * Accepts: full URL (https://host/a/TOKEN), path (/a/TOKEN), bare TOKEN.
 */
function extractToken(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  // Path-based match wins (handles both full URL and path)
  const m = s.match(/\/a\/([A-Za-z0-9_-]{6,})/)
  if (m) return m[1]
  // Bare token: nanoid default uses A-Za-z0-9_-, 12 chars in our schema
  if (/^[A-Za-z0-9_-]{6,64}$/.test(s)) return s
  return null
}
