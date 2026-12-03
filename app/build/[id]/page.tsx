import BuildSession from '@/components/builds/build-session'
import ClientOnly from '@/components/client-only'

export const metadata = { title: 'Four-level build' }

export default async function BuildPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6">
      <ClientOnly>
        <BuildSession id={id} />
      </ClientOnly>
    </main>
  )
}
