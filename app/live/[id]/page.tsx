import ClientOnly from '@/components/client-only'
import LiveSession from '@/components/live/live-session'
import { LIVE_BUGS } from '@/data/live'

export const metadata = { title: 'Live debugging' }

export function generateStaticParams() {
  return LIVE_BUGS.map((b) => ({ id: b.id }))
}

export default async function LivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6">
      <ClientOnly>
        <LiveSession id={id} />
      </ClientOnly>
    </main>
  )
}
