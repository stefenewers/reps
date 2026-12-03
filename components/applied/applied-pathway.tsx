import Link from 'next/link'
import { APPLIED_RESOURCES, APPLIED_UNITS, CASE_BY_ID } from '@/data/applied'
import { LESSON_BY_ID } from '@/data/course/lessons'

/** Learn: the product/support pathway as sequential cards (duration, purpose, resources with fallbacks, practice, cases). */
export default function AppliedPathway() {
  return (
    <section id="applied-pathway" aria-labelledby="applied-pathway-h" className="scroll-mt-20" data-testid="applied-pathway">
      <h3 id="applied-pathway-h" className="text-[18px] font-semibold tracking-tight text-ink">
        Product and support engineering pathway
      </h3>
      <p className="mt-1 max-w-[760px] text-[13.5px] text-muted">
        The primary lane from Dec 3, in order. Every unit works offline: the lessons teach it, the links are optional extra material, the practice reps make it automatic, and the cases test it the way interviews do.
      </p>
      <ol className="mt-4 flex flex-col gap-3">
        {APPLIED_UNITS.map((u) => {
          const lessons = u.lessonIds.map((id) => LESSON_BY_ID[id]).filter(Boolean)
          const resources = APPLIED_RESOURCES.filter((r) => r.unitId === u.id)
          const minutes = lessons.reduce((n, l) => n + (l.minutes ?? 15), 0)
          return (
            <li key={u.id} className="rounded-xl bg-bg px-4 py-3.5 shadow-[0_0_0_1px_var(--hairline)]" data-unit={u.id}>
              <p className="text-[15px] font-semibold">
                {u.code} · {u.title} <span className="num text-[12.5px] font-normal text-muted">· lessons ~{minutes} min · {u.repIds.length} reps · {u.caseIds.length} cases</span>
              </p>
              <p className="text-[13px] text-ink-2">{u.why}</p>
              {lessons.length > 0 && (
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {lessons.map((l) => (
                    <li key={l.id} className="text-[13.5px]">
                      <Link className="font-medium underline underline-offset-2" href={`/learn/${l.id}`}>
                        {l.title}
                      </Link>{' '}
                      <span className="num text-[12px] text-muted">~{l.minutes ?? 15} min</span>
                    </li>
                  ))}
                </ul>
              )}
              {u.repIds.length > 0 && (
                <p className="mt-1 text-[13px]">
                  Practice:{' '}
                  <Link className="underline" href={`/rep/${u.repIds[0]}`}>
                    start the {u.repIds.length} reps
                  </Link>
                </p>
              )}
              {u.caseIds.length > 0 && (
                <p className="mt-1 text-[13px]">
                  Cases:{' '}
                  {u.caseIds.map((id, i) => (
                    <span key={id}>
                      {i ? ' · ' : ''}
                      <Link className="underline" href={`/case/${id}`}>
                        {CASE_BY_ID[id]?.code}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
              {resources.length > 0 && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-[13px] text-muted">Optional resources ({resources.length})</summary>
                  <ul className="mt-1 flex flex-col gap-1 text-[13px]">
                    {resources.map((r) => (
                      <li key={r.id}>
                        <a className="underline" href={r.url} target="_blank" rel="noreferrer">
                          {r.title}
                        </a>{' '}
                        <span className="text-muted">
                          ({r.publisher}, ~{r.minutes} min est.{r.checkedOn ? `, link checked ${r.checkedOn}` : ', link not checked'}) · {r.goal} Then: {r.followUp}
                          {LESSON_BY_ID[r.fallbackLessonId] ? (
                            <>
                              {' '}
                              No access? Use{' '}
                              <Link className="underline" href={`/learn/${r.fallbackLessonId}`}>
                                {LESSON_BY_ID[r.fallbackLessonId].title}
                              </Link>
                              .
                            </>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
