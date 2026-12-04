// shortcut: hàng đợi trong bộ nhớ, chạy lần lượt, mất việc khi restart (job phục hồi sẽ đánh FAILED);
// chuyển sang hàng đợi bền khi chạy nhiều instance
export const createJobQueue = (onError: (error: unknown) => void) => {
  let tail = Promise.resolve()

  return (job: () => Promise<void>): void => {
    tail = tail.then(job).catch(onError)
  }
}
