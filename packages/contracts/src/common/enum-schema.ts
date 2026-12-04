import { Type } from "typebox"

// Tạo schema enum chuỗi từ danh sách giá trị, giữ kiểu literal union cho Static
export const enumSchema = <const T extends readonly string[]>(values: T) => {
  return Type.Unsafe<T[number]>(Type.Enum([...values]))
}
