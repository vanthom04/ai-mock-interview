import { CompletionPage } from "@/features/performance-report/components/completion-page";
export default async function CompletedPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <CompletionPage sessionId={id} />; }
