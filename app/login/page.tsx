import { redirect } from "next/navigation"
import { getSession } from "@/lib/auth/session"
import { LoginForm } from "./login-form"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const session = await getSession()
  if (session) redirect("/dashboard")
  const { next } = await searchParams
  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold">Kiểm kê tài sản</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Đăng nhập bằng mã PIN
          </p>
        </div>
        <LoginForm nextPath={next} />
      </div>
    </div>
  )
}
