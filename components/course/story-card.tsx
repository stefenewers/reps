'use client'

import { useState } from 'react'
import { useReps } from '@/components/reps-provider'
import { STORY_TEMPLATE, type StoryPrompt } from '@/data/course/prep-content'
import { storyKey, type StoryState } from '@/lib/course/prep-plan'

const KIND: Record<StoryPrompt['kind'], string> = { star: 'Behavioral (STAR+R)', 'deep-dive': 'Deep-dive', intro: 'Tell me about yourself' }

/** Today's story: write it on the STAR+R card once, then retell it aloud on a 2-minute timer every few days. */
export default function StoryCard({ prompt, label }: { prompt: StoryPrompt; label?: string }) {
  const { repo, today } = useReps()
  const key = storyKey(prompt.id)
  const saved = repo.state<StoryState>(key) ?? {}
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? saved.answer ?? ''
  const written = Boolean(saved.answer?.trim())
  const retoldToday = saved.retold?.includes(today)
  // Merge: story:<id> is shared with the Interview stories checklist (its {status} must survive).
  const save = (patch: Partial<StoryState>) => void repo.setState(key, { ...(repo.state<object>(key) ?? {}), ...patch })
  return (
    <div data-testid="prep-story" data-written={written}>
      <p className="label">
        {label ? `${label} · ` : ''}
        {KIND[prompt.kind]}
        {prompt.experience ? ` · ${prompt.experience}` : ''}
      </p>
      <p className="text-[14px] font-medium">{prompt.prompt}</p>
      {(prompt.themes?.length || prompt.lps?.length) && (
        <p className="text-[12px] text-muted" data-testid="story-tags">
          {[...(prompt.themes ?? []), ...(prompt.lps ?? []).map((lp) => `LP: ${lp}`)].join(' · ')}
        </p>
      )}
      <ul className="ml-4 list-disc text-[12.5px] text-muted">
        {prompt.tips.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
      <textarea
        className="input mt-1.5 min-h-[110px] !text-[14px]"
        placeholder={prompt.kind === 'star' ? STORY_TEMPLATE : 'From what actually happened. A number only if it is real.'}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        data-testid="story-answer"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button type="button" className="btn" disabled={!text.trim()} onClick={() => save({ answer: text.trim(), savedOn: today })}>
          Save the story
        </button>
        {written && (
          <button type="button" className="btn btn-ghost" disabled={retoldToday} onClick={() => save({ retold: [...(saved.retold ?? []), today] })} data-testid="story-retold">
            {retoldToday ? 'Retold today' : 'I retold it aloud (2-minute timer)'}
          </button>
        )}
        {saved.retold?.length ? <span className="num text-[12px] text-muted">Retold {saved.retold.length}×, last {saved.retold.at(-1)}</span> : null}
      </div>
    </div>
  )
}
