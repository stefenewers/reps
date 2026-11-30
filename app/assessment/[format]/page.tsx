import AssessmentSession from '@/components/assessment-session'

export const metadata = { title: 'Online assessment' }

export default async function AssessmentPage({ params }: { params: Promise<{ format: string }> }) {
  const { format } = await params
  return <AssessmentSession format={format} />
}
