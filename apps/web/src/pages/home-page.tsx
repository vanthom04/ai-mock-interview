import { useQuery } from "@tanstack/react-query"

import { fetchHealthz } from "@/lib/api-client"

export const HomePage = () => {
  const { data, isPending, isError } = useQuery({ queryKey: ["healthz"], queryFn: fetchHealthz })

  const apiStatus = isPending
    ? "Đang kiểm tra kết nối API..."
    : isError
      ? "Không kết nối được API"
      : `API: ${data.data.status} · Database: ${data.data.database}`

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4">
      <h1 className="bg-linear-to-br from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-7xl font-bold tracking-wide text-transparent">
        AI MOCK INTERVIEW
      </h1>
      <p className="text-slate-500">{apiStatus}</p>
    </div>
  )
}
