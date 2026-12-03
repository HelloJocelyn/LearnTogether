import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './WorkstationProjects.css'

const labels = {
  planned: '规划中',
  design: '设计中',
  building: '开发中',
  live: '已上线',
  paused: '暂缓',
} as const

type Project = {
  id: string
  title: string
  status: keyof typeof labels
  next: string
  repo: string
}

const projectsPath = '/api/workstation/projects'

export default function WorkstationProjects() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState<Project | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(projectsPath, { signal: controller.signal })
        if (!response.ok) throw new Error()
        const items: unknown = await response.json()
        if (!Array.isArray(items)) throw new Error()
        if (!controller.signal.aborted) setProjects(items as Project[])
      } catch {
        if (!controller.signal.aborted) setLoadError('暂时读不到项目，请确认 Go 后端已启动。')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [loadAttempt])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const { id, status, next, repo } = draft
      const response = await fetch(`${projectsPath}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, next, repo }),
      })
      if (response.status === 400) {
        setSaveError('请检查项目状态、下一步和 GitHub 仓库地址。')
        return
      }
      if (!response.ok) throw new Error()
      const project: Project = await response.json()
      setProjects((items) => items.map((item) => (item.id === project.id ? project : item)))
      setDraft(null)
    } catch {
      setSaveError('暂时无法保存，请稍后重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="workstation-projects">
      <header className="workstation-projects-header">
        <div><p>个人工作站</p><h1>项目管理</h1></div>
        <a href="/personal-preview.html">返回个人站预览</a>
      </header>
      {loading && <p role="status">正在读取项目…</p>}
      {loadError && (
        <div role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => {
            setLoadError('')
            setLoading(true)
            setLoadAttempt((attempt) => attempt + 1)
          }}>重试</button>
        </div>
      )}
      <div className="workstation-project-list">
        {projects.map((project) => (
          <article className="workstation-project" key={project.id}>
            <div className="workstation-project-row">
              <div>
                <div className="workstation-title"><h2>{project.title}</h2><span>{labels[project.status]}</span></div>
                <p>{project.next || '还没有记录下一步。'}</p>
              </div>
              <div className="workstation-project-actions">
                {project.repo && <a href={project.repo} target="_blank" rel="noreferrer" aria-label={`${project.title}的 GitHub 仓库`}>GitHub</a>}
                <button type="button" aria-label={`编辑${project.title}`} disabled={saving} onClick={() => {
                  setSaveError('')
                  setDraft({ ...project })
                }}>编辑</button>
              </div>
            </div>
            {draft?.id === project.id && (
              <form className="workstation-project-form" onSubmit={save}>
                <label>状态
                  <select value={draft.status} disabled={saving} onChange={(e) => setDraft({ ...draft, status: e.target.value as Project['status'] })}>
                    {Object.entries(labels).map(([value, text]) => <option value={value} key={value}>{text}</option>)}
                  </select>
                </label>
                <label>下一步
                  <textarea value={draft.next} maxLength={160} rows={2} disabled={saving} onChange={(e) => setDraft({ ...draft, next: e.target.value })} />
                </label>
                <label>GitHub 仓库
                  <input type="url" value={draft.repo} maxLength={200} disabled={saving} onChange={(e) => setDraft({ ...draft, repo: e.target.value })} />
                </label>
                {saveError && <p role="alert">{saveError}</p>}
                <div className="workstation-project-actions">
                  <button type="submit" disabled={saving}>{saving ? '保存中…' : '保存'}</button>
                  <button type="button" disabled={saving} onClick={() => setDraft(null)}>取消</button>
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
    </main>
  )
}
