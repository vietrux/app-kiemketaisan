import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { format } from "date-fns"

type Row = {
  check: {
    id: number
    actualLocation: string | null
    condition: "good" | "damaged" | "missing" | "needs_repair"
    notes: string | null
    checkedAt: Date
  }
  inspector: { name: string } | null
  campaign: { name: string } | null
}

const CONDITION_LABEL: Record<Row["check"]["condition"], string> = {
  good: "Tốt",
  damaged: "Hư hỏng",
  missing: "Mất",
  needs_repair: "Cần sửa",
}

const CONDITION_VARIANT: Record<
  Row["check"]["condition"],
  "default" | "secondary" | "destructive" | "outline"
> = {
  good: "default",
  damaged: "destructive",
  missing: "destructive",
  needs_repair: "outline",
}

export function CheckHistory({ checks }: { checks: Row[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Lịch sử kiểm kê ({checks.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        {checks.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa có lần kiểm kê nào
          </p>
        ) : (
          <div className="space-y-3">
            {checks.map(({ check, inspector, campaign }) => (
              <div key={check.id} className="border rounded-md p-3">
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <div className="text-sm font-medium">
                    {campaign?.name ?? "—"}
                  </div>
                  <Badge variant={CONDITION_VARIANT[check.condition]}>
                    {CONDITION_LABEL[check.condition]}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mb-1">
                  {format(check.checkedAt, "dd/MM/yyyy HH:mm")} · Người kiểm:{" "}
                  {inspector?.name ?? "—"}
                </div>
                {check.actualLocation && (
                  <div className="text-sm">
                    Vị trí thực tế:{" "}
                    <span className="font-medium">{check.actualLocation}</span>
                  </div>
                )}
                {check.notes && (
                  <div className="text-sm text-muted-foreground mt-1">
                    {check.notes}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
