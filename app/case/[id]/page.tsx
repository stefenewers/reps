import CaseWorkspace from '@/components/applied/case-workspace'
import ClientOnly from '@/components/client-only'

export const metadata = { title: 'Case' }

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6">
      <ClientOnly>
        <CaseWorkspace caseId={id} />
      </ClientOnly>
    </main>
  )
}
