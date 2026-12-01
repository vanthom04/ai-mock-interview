import { ReportPage } from "@/features/performance-report/components/report-page";
export default async function InterviewReportPage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <ReportPage sessionId={id} />; }
