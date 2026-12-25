// Hàng đợi trong tiến trình chạy tuần tự. Mỗi module tự khôi phục công việc từ DB khi khởi động.
export const createJobQueue = (onError: (error: unknown) => void) => {
  let tail = Promise.resolve()

  return (job: () => Promise<void>): void => {
    tail = tail.then(job).catch(onError)
  }
}
