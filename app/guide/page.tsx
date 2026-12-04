import ClientOnly from '@/components/client-only'
import GuideView from '@/components/guide/guide-view'

export const metadata = { title: 'How a training day runs' }

export default function GuidePage() {
  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6">
      <ClientOnly>
        <GuideView />
      </ClientOnly>
    </main>
  )
}
