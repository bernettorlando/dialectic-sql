import { useEffect, useState } from 'react'
import { Bookmark, Cpu, Flame } from 'lucide-react'
import { HomeView } from './components/HomeView'
import { SaveResumeModal } from './components/SaveResumeModal'
import { SocraticWorkspace } from './components/SocraticWorkspace'
import { SkillMapView } from './components/visualizations/SkillMapView'
import { SqlVisualizerSandbox } from './components/visualizations/SqlVisualizerSandbox'
import { semanticGrader } from './engine/semanticGrader'
import {
  advanceDiagnostic,
  applyCorrectOutcome,
  applyIncorrectOutcome,
  createInitialSession,
  getOverallMasteryPercent,
  jumpToQuestion,
  loadSessionFromStorage,
  saveSessionToStorage,
  skipDiagnosticToLearning,
  switchActiveSubskill,
  triggerJustTellMe,
} from './engine/socraticEngine'
import { getDatabase } from './engine/sqliteEngine'
import type {
  SemanticEngineStatus,
  SocraticSessionState,
  SubskillId,
  WorkspaceTab,
} from './types/socratic'

export function App() {
  const [tab, setTab] = useState<WorkspaceTab>('home')
  const [session, setSession] = useState<SocraticSessionState>(
    () => loadSessionFromStorage() ?? createInitialSession(),
  )
  const [aiStatus, setAiStatus] = useState<SemanticEngineStatus>('idle')
  const [aiProgress, setAiProgress] = useState(0)
  const [aiMeta, setAiMeta] = useState('')
  const [showSaveModal, setShowSaveModal] = useState(false)

  useEffect(() => {
    saveSessionToStorage(session)
  }, [session])

  useEffect(() => {
    void getDatabase()
    const unsub = semanticGrader.subscribe((status, progress, modelMeta) => {
      setAiStatus(status)
      setAiProgress(progress)
      if (modelMeta) setAiMeta(modelMeta)
    })
    semanticGrader.warmup()
    return unsub
  }, [])

  const overallPct = getOverallMasteryPercent(session.skillMap, session.targetLevel)

  function handleSelectSubskill(id: SubskillId) {
    setSession((prev) => switchActiveSubskill(prev, id))
    setTab('learn')
  }

  function handleJumpToQuestion(questionId: string) {
    setSession((prev) => jumpToQuestion(prev, questionId))
    setTab('learn')
  }

  return (
    <div className="app-root">
      <header className={`top-nav ${tab === 'home' ? 'is-home' : ''}`}>
        <div className="top-nav-inner">
          <button
            type="button"
            className="brand-block"
            onClick={() => setTab('home')}
            aria-label="Dialectic Home"
          >
            <svg
              className="brand-mark"
              width="26"
              height="26"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
            >
              <rect width="32" height="32" rx="8" fill="#0B1120" />
              <circle cx="10.5" cy="11" r="2.75" fill="#60A5FA" />
              <circle cx="10.5" cy="21" r="2.75" fill="#34D399" />
              <circle cx="22" cy="16" r="3" fill="#FFFFFF" />
              <path
                d="M13 11.8L19.2 14.9M13 20.2L19.2 17.1"
                stroke="#94A3B8"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="brand-wordmark">Dialectic</span>
          </button>

          <nav className="nav-tabs" aria-label="Workspace navigation">
            <button
              id="nav-home"
              type="button"
              className={tab === 'home' ? 'nav-tab active' : 'nav-tab'}
              onClick={() => setTab('home')}
            >
              Overview
            </button>
            <button
              id="nav-learn"
              type="button"
              className={tab === 'learn' ? 'nav-tab active' : 'nav-tab'}
              onClick={() => setTab('learn')}
            >
              Practice
            </button>
            <button
              id="nav-skillmap"
              type="button"
              className={tab === 'skill_map' ? 'nav-tab active' : 'nav-tab'}
              onClick={() => setTab('skill_map')}
            >
              <span>Skill Map</span>
              <span className="nav-pct mono">{overallPct}%</span>
            </button>
            <button
              id="nav-visualizer"
              type="button"
              className={tab === 'visualizer' ? 'nav-tab active' : 'nav-tab'}
              onClick={() => setTab('visualizer')}
            >
              SQL Lab
            </button>
          </nav>

          <div className="nav-controls">
            <span className="streak-indicator mono" title="Daily practice streak">
              <Flame size={14} />
              <span>{session.streakDays || 1}d</span>
            </span>

            <button
              id="load-wasm-ai-btn"
              type="button"
              className={`ai-engine-btn status-${aiStatus}`}
              onClick={() => semanticGrader.warmup()}
              title={
                aiMeta ||
                'Custom 448 KB INT8 ONNX Cross-Encoder running locally on CPU WebAssembly'
              }
            >
              <Cpu size={14} />
              <span>
                {aiStatus === 'ready' && 'Local SQL AI'}
                {aiStatus === 'loading' && `Loading ${aiProgress}%`}
                {aiStatus === 'idle' && 'Local SQL AI'}
                {aiStatus === 'fallback' && 'Instant Grader'}
              </span>
            </button>

            <button
              id="open-save-modal-btn"
              type="button"
              className="secondary-btn compact-btn"
              onClick={() => setShowSaveModal(true)}
            >
              <Bookmark size={14} />
              <span>Save</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`app-main ${tab === 'home' ? 'home-main' : ''}`}>
        {tab === 'home' && (
          <HomeView
            session={session}
            onStartPrimary={() => setTab('learn')}
            onJumpToQuestion={handleJumpToQuestion}
            onSelectSubskill={handleSelectSubskill}
            onOpenLab={() => setTab('visualizer')}
            onOpenSkillMap={() => setTab('skill_map')}
          />
        )}

        {tab === 'learn' && (
          <SocraticWorkspace
            session={session}
            onDiagnosticAnswer={(isCorrect, label) =>
              setSession((prev) => advanceDiagnostic(prev, isCorrect, label))
            }
            onSkipDiagnostic={() =>
              setSession((prev) => skipDiagnosticToLearning(prev, 'joins'))
            }
            onCorrectAnswer={(studentText, extra) =>
              setSession((prev) => applyCorrectOutcome(prev, studentText, extra))
            }
            onIncorrectAnswer={(studentText, options) =>
              setSession((prev) => applyIncorrectOutcome(prev, studentText, options))
            }
            onJustTellMe={() => setSession((prev) => triggerJustTellMe(prev))}
            onSelectSubskill={handleSelectSubskill}
            onChangeDifficulty={(difficulty) =>
              setSession((prev) => ({ ...prev, difficulty }))
            }
            onOpenSkillMap={() => setTab('skill_map')}
          />
        )}

        {tab === 'skill_map' && (
          <SkillMapView
            session={session}
            onSelectSubskill={handleSelectSubskill}
            onChangeTargetLevel={(targetLevel) =>
              setSession((prev) => ({ ...prev, targetLevel }))
            }
          />
        )}

        {tab === 'visualizer' && <SqlVisualizerSandbox />}
      </main>

      {showSaveModal && (
        <SaveResumeModal
          session={session}
          onClose={() => setShowSaveModal(false)}
          onResumeState={(restored) => {
            setSession(restored)
            setTab('learn')
          }}
          onResetSession={() => {
            setSession(createInitialSession())
            setTab('learn')
          }}
        />
      )}
    </div>
  )
}

export default App
