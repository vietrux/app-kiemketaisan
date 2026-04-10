import { z } from "zod"

export const AssetSchema = z.object({
  code: z.string().min(1, "Mã tài sản không được trống").max(64),
  name: z.string().min(1, "Tên không được trống").max(255),
  category: z.string().max(128).optional().or(z.literal("")),
  defaultLocation: z.string().max(255).optional().or(z.literal("")),
  purchaseDate: z.string().max(32).optional().or(z.literal("")),
  originalValue: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === null || v === "") return null
      const n = typeof v === "number" ? v : Number(v)
      return Number.isFinite(n) ? n : null
    }),
  notes: z.string().max(2000).optional().or(z.literal("")),
})

export type AssetInput = z.infer<typeof AssetSchema>
