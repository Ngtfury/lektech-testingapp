import { redirect } from "next/navigation";

export default async function ProctorExamRedirectPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  redirect(`/admin/exams/${examId}/monitor`);
}
