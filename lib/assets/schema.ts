import { z } from "zod"

// Predefined options (align with mẫu kiểm kê TS/CCDC)
export const DEPARTMENT_OPTIONS = [
  "Phòng Tổng hợp",
  "Phòng kinh doanh",
  "Phòng kỹ thuật",
  "Phòng Marketing",
] as const

export const LOCATION_OPTIONS = [
  "Kho Củ Chi",
  "Kho HN",
  "Văn phòng HN",
] as const

export const USAGE_STATUS_OPTIONS = [
  "Sử dụng bình thường",
  "Hỏng chờ thanh lý",
  "Lưu kho",
] as const

const optStr = (max = 255) =>
  z.string().max(max).optional().or(z.literal("")).or(z.null())

export const AssetSchema = z.object({
  code: z.string().min(1, "Mã tài sản không được trống").max(64),
  name: z.string().min(1, "Tên không được trống").max(255),
  category: optStr(128),
  defaultLocation: optStr(255),
  purchaseDate: optStr(32),
  origin: optStr(128),
  originalValue: z
    .union([z.string(), z.number()])
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined || v === null || v === "") return null
      const n = typeof v === "number" ? v : Number(v)
      return Number.isFinite(n) ? n : null
    }),
  notes: optStr(2000),
  // mẫu kiểm kê
  userName: optStr(255),
  department: optStr(255),
  location: optStr(255),
  usageStatus: optStr(255),
})

export type AssetInput = z.infer<typeof AssetSchema>
