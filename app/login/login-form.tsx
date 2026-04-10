"use client"

import { useState, useTransition } from "react"
import { loginAction } from "./actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Card, CardContent } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [role, setRole] = useState<"admin" | "mod">("admin")
  const [pin, setPin] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <Card>
      <CardContent className="pt-6">
        <form
          action={(fd) => {
            setError(null)
            fd.set("role", role)
            if (nextPath) fd.set("next", nextPath)
            startTransition(async () => {
              const res = await loginAction(fd)
              if (res && !res.ok) setError(res.error)
            })
          }}
          className="space-y-5"
        >
          <div className="space-y-2">
            <Label>Vai trò</Label>
            <RadioGroup
              value={role}
              onValueChange={(v) => setRole(v as "admin" | "mod")}
              className="grid grid-cols-2 gap-2"
            >
              <label
                htmlFor="role-admin"
                className="flex items-center gap-2 rounded-md border p-3 cursor-pointer hover:bg-accent data-[state=checked]:border-primary"
              >
                <RadioGroupItem value="admin" id="role-admin" />
                <span className="text-sm font-medium">Quản trị</span>
              </label>
              <label
                htmlFor="role-mod"
                className="flex items-center gap-2 rounded-md border p-3 cursor-pointer hover:bg-accent"
              >
                <RadioGroupItem value="mod" id="role-mod" />
                <span className="text-sm font-medium">Kiểm kê viên</span>
              </label>
            </RadioGroup>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pin">Mã PIN</Label>
            <Input
              id="pin"
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="\d{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••••"
              required
            />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Đang đăng nhập..." : "Đăng nhập"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
