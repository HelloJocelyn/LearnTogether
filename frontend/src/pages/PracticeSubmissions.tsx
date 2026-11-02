import { useCallback, useEffect, useState } from 'react'

import {
  apiBaseUrl,
  deletePracticeSubmission,
  listPracticeSubmissions,
  type PracticeSubmission,
} from '../api'
import { useI18n } from '../i18n'

function PracticeItem({
  s,
  onDelete,
}: {
  s: PracticeSubmission
  onDelete: (id: number) => void
}) {
  const { t } = useI18n()
  const a = s.analysis
  const mistakes = a?.mistakes ?? []
  const weak = a?.weak_points ?? []
  const tips = a?.suggestions ?? []

  return (
    <li className="rowItem" style={{ alignItems: 'flex-start', gap: 12 }}>
      <a href={`${apiBaseUrl()}${s.image_url}`} target="_blank" rel="noreferrer">
        <img
          src={`${apiBaseUrl()}${s.image_url}`}
          alt=""
          style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8 }}
        />
      </a>
      <div className="rowText" style={{ flex: 1 }}>
        <div className="rowTop">
          <strong>{a?.subject || t('practice.untitled')}</strong>
          {a?.score_percent != null ? (
            <span style={{ marginLeft: 8 }}>
              {t('practice.score', { score: a.score_percent })}
              {a.correct_count != null && a.total_questions != null
                ? ` (${a.correct_count}/${a.total_questions})`
                : ''}
            </span>
          ) : null}
        </div>
        <div className="muted">
          {new Date(s.created_at).toLocaleString()}
          {s.nickname ? ` · ${s.nickname}` : ''}
        </div>
        {s.status === 'failed' ? (
          <p className="muted">{t('practice.failed', { error: s.error })}</p>
        ) : s.status === 'pending' ? (
          <p className="muted">{t('practice.pending')}</p>
        ) : (
          <>
            <p>{s.summary}</p>
            {mistakes.length > 0 ? (
              <details>
                <summary>{t('practice.mistakes', { count: mistakes.length })}</summary>
                <ul>
                  {mistakes.map((m, i) => (
                    <li key={i}>
                      <div>{m.question}</div>
                      <div className="muted">
                        {t('practice.yourAnswer')}: {m.student_answer} · {t('practice.correctAnswer')}:{' '}
                        {m.correct_answer}
                      </div>
                      <div>{m.explanation}</div>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            {weak.length > 0 ? (
              <p>
                <strong>{t('practice.weakPoints')}:</strong> {weak.join(' · ')}
              </p>
            ) : null}
            {tips.length > 0 ? (
              <div>
                <strong>{t('practice.suggestions')}:</strong>
                <ul>
                  {tips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
      <button type="button" className="secondary" onClick={() => onDelete(s.id)}>
        {t('practice.delete')}
      </button>
    </li>
  )
}

export default function PracticeSubmissions() {
  const { t } = useI18n()
  const [items, setItems] = useState<PracticeSubmission[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    listPracticeSubmissions()
      .then((rows) => {
        setItems(rows)
        setError('')
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const onDelete = (id: number) => {
    if (!window.confirm(t('practice.confirmDelete'))) return
    deletePracticeSubmission(id)
      .then(load)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <div className="page">
      <main className="main">
        <section className="card">
          <div className="titleRow">
            <h2>{t('practice.title')}</h2>
            <button type="button" className="secondary" onClick={load}>
              {t('practice.refresh')}
            </button>
          </div>
          <p className="muted">{t('practice.hint')}</p>
          {error ? <p className="error">{error}</p> : null}
          {items === null ? (
            <p className="muted">{t('practice.loading')}</p>
          ) : items.length === 0 ? (
            <p className="muted">{t('practice.none')}</p>
          ) : (
            <ul className="list">
              {items.map((s) => (
                <PracticeItem key={s.id} s={s} onDelete={onDelete} />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
