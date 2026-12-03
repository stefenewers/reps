import CaseMock from '@/components/applied/case-mock'
import ClientOnly from '@/components/client-only'

export const metadata = { title: 'Timed mock' }

export default async function CaseMockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6">
      <ClientOnly>
        <CaseMock mockId={id} />
      </ClientOnly>
    </main>
  )
}
