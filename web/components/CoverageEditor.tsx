import type { Definition } from '../../src/domain'
import { commaSeparated } from '../builder-input'
import { ConditionEditor } from './ConditionEditor'
import { EditorSection } from './EditorSection'

export function CoverageEditor({
  draft,
  keys,
  update,
}: {
  draft: Definition
  keys: string[]
  update: (patch: Partial<Definition>) => void
}) {
  return (
    <div className="stack">
      <div className="form-grid">
        <label>
          Coverage limit (INR)
          <input
            type="number"
            value={draft.limit}
            onChange={(e) => update({ limit: Number(e.target.value) })}
          />
        </label>
        <label>
          Required document labels, comma-separated
          <input
            defaultValue={draft.documents.join(', ')}
            onChange={(e) => update({ documents: commaSeparated(e.target.value) })}
          />
        </label>
      </div>
      <ConditionEditor
        label="Eligible when"
        value={draft.eligibility}
        keys={keys}
        onChange={(eligibility) => update({ eligibility })}
      />
      <h3>Conditional document requirements</h3>
      {(draft.documentRules ?? []).map((rule, index) => {
        const updateRule = (patch: Partial<typeof rule>) =>
          update({
            documentRules: draft.documentRules?.map((item, i) =>
              i === index ? { ...item, ...patch } : item
            ),
          })
        return (
          <EditorSection key={index} title={rule.document || 'New document rule'}>
            <label>
              Document label
              <input
                value={rule.document}
                onChange={(e) => updateRule({ document: e.target.value })}
              />
            </label>
            <ConditionEditor
              label="Require document when"
              value={rule.when}
              keys={keys}
              onChange={(when) => updateRule({ when })}
            />
            <button
              className="quiet"
              onClick={() =>
                update({ documentRules: draft.documentRules?.filter((_, i) => index !== i) })
              }
            >
              Remove rule
            </button>
          </EditorSection>
        )
      })}
      <button
        className="secondary fit"
        onClick={() =>
          update({
            documentRules: [
              ...(draft.documentRules ?? []),
              { document: '', when: { field: 'claim_amount', op: 'gt', value: 10000 } },
            ],
          })
        }
      >
        Add document rule
      </button>
    </div>
  )
}
