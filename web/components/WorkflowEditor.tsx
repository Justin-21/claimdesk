import type { Stage } from '../../src/domain'
import { builderId } from '../builder-input'
import { roles } from '../types'
import { ConditionEditor } from './ConditionEditor'
import { EditorSection } from './EditorSection'

export function WorkflowEditor({
  stages,
  keys,
  update,
}: {
  stages: Stage[]
  keys: string[]
  update: (stages: Stage[]) => void
}) {
  return (
    <div className="stack">
      {stages.map((stage, index) => {
        const mutate = (patch: Partial<typeof stage>) =>
          update(stages.map((item, i) => (i === index ? { ...item, ...patch } : item)))
        const move = (direction: number) => {
          const ordered = [...stages]
          ordered.splice(index + direction, 0, ordered.splice(index, 1)[0])
          update(ordered)
        }
        return (
          <EditorSection
            key={stage.id}
            title={stage.label || 'Untitled stage'}
            description={
              (stage.seniorOnly ? 'Senior reviewer' : roles[stage.role]) +
              ' · ' +
              stage.hours +
              ' h'
            }
          >
            <div className="row editor-actions">
              <button
                className="quiet"
                aria-label="Move stage up"
                disabled={index === 0}
                onClick={() => move(-1)}
              >
                ↑
              </button>
              <button
                className="quiet"
                aria-label="Move stage down"
                disabled={index === stages.length - 1}
                onClick={() => move(1)}
              >
                ↓
              </button>
              <button
                className="quiet"
                onClick={() => update(stages.filter((item) => item.id !== stage.id))}
              >
                Remove
              </button>
            </div>
            <div className="form-grid">
              <label>
                Stage name
                <input value={stage.label} onChange={(e) => mutate({ label: e.target.value })} />
              </label>
              <label>
                Assigned role
                <select
                  value={stage.role}
                  onChange={(e) =>
                    mutate({
                      role: e.target.value as typeof stage.role,
                      escalateTo: undefined,
                      seniorOnly: undefined,
                    })
                  }
                >
                  <option value="officer">Claims Officer</option>
                  <option value="reviewer">Reviewer</option>
                </select>
              </label>
              <label>
                Deadline in hours
                <input
                  type="number"
                  min="1"
                  value={stage.hours}
                  onChange={(e) => mutate({ hours: Number(e.target.value) })}
                />
              </label>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={stage.allowReject !== false}
                  onChange={(e) => mutate({ allowReject: e.target.checked })}
                />{' '}
                Can reject
              </label>
              {stage.role === 'reviewer' && (
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={!!stage.seniorOnly}
                    onChange={(e) =>
                      mutate({ seniorOnly: e.target.checked, escalateTo: undefined })
                    }
                  />
                  Senior reviewers only
                </label>
              )}
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!stage.requiresVerifiedEvidence}
                  onChange={(e) => mutate({ requiresVerifiedEvidence: e.target.checked })}
                />
                Require verified evidence to advance
              </label>
              <label>
                Escalate after deadline
                <select
                  value={stage.escalateTo ?? ''}
                  disabled={stage.seniorOnly}
                  onChange={(e) =>
                    mutate({ escalateTo: (e.target.value || undefined) as typeof stage.escalateTo })
                  }
                >
                  <option value="">Keep current assignment</option>
                  {stage.role !== 'officer' && <option value="officer">Claims Officer</option>}
                  {stage.role !== 'reviewer' && <option value="reviewer">Reviewer</option>}
                </select>
              </label>
            </div>
            <ConditionEditor
              label="Include stage when"
              value={stage.when}
              keys={keys}
              onChange={(when) => mutate({ when })}
            />
          </EditorSection>
        )
      })}
      <button
        className="secondary fit"
        onClick={() =>
          update([...stages, { id: builderId(), label: 'New stage', role: 'reviewer', hours: 48 }])
        }
      >
        Add stage
      </button>
    </div>
  )
}
