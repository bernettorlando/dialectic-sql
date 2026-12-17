import { useState } from 'react'
import { Check, Copy, RotateCcw, X } from 'lucide-react'
import {
  deserializeSessionToken,
  serializeSessionToken,
} from '../engine/socraticEngine'
import type { SocraticSessionState } from '../types/socratic'

interface SaveResumeModalProps {
  session: SocraticSessionState
  onClose: () => void
  onResumeState: (next: SocraticSessionState) => void
  onResetSession: () => void
}

export function SaveResumeModal({
  session,
  onClose,
  onResumeState,
  onResetSession,
}: SaveResumeModalProps) {
  const token = serializeSessionToken(session)
  const [copied, setCopied] = useState(false)
  const [pasteValue, setPasteValue] = useState('')
  const [error, setError] = useState('')

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  function handleRestore() {
    const restored = deserializeSessionToken(pasteValue)
    if (!restored) {
      setError('Invalid state token. Paste the full DIALECTIC-SQL:... string.')
      return
    }
    onResumeState(restored)
    onClose()
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Save or resume progress">
      <div className="modal-sheet">
        <div className="modal-header">
          <h2 className="modal-title">Save or Resume Progress</h2>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          Your progress auto-saves locally in this browser. Copy this compact token to move your Skill Map between your phone and laptop with zero account required.
        </p>

        <div className="modal-section">
          <label className="mini-table-caption" htmlFor="export-token-box">
            Your current state token
          </label>
          <div className="token-row">
            <input
              id="export-token-box"
              className="token-input mono"
              readOnly
              value={token}
            />
            <button type="button" className="secondary-btn" onClick={() => void handleCopy()}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <div className="modal-section">
          <label className="mini-table-caption" htmlFor="import-token-box">
            Resume from saved token
          </label>
          <textarea
            id="import-token-box"
            className="explain-textarea mono"
            rows={2}
            placeholder="Paste DIALECTIC-SQL:... token here"
            value={pasteValue}
            onChange={(e) => {
              setPasteValue(e.target.value)
              setError('')
            }}
          />
          {error && <div className="inline-error">{error}</div>}
          <div className="modal-footer-actions">
            <button
              type="button"
              className="text-link-btn danger-link"
              onClick={() => {
                onResetSession()
                onClose()
              }}
            >
              <RotateCcw size={14} />
              <span>Restart diagnostic</span>
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={handleRestore}
              disabled={!pasteValue.trim()}
            >
              Restore session
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
