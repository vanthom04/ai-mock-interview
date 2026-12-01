import type { ReactNode } from "react";

export function SectionHeading({ title, description, trailing }: { title: string; description?: string; trailing?: ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[28px] font-semibold leading-tight tracking-[-.02em] text-on-surface sm:text-[32px]">{title}</h1>{description && <p className="mt-2 max-w-3xl text-sm leading-6 text-on-surface-variant sm:text-base">{description}</p>}</div>{trailing}</div>;
}
