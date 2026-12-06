import { useState } from 'react'
import type { Field } from '../../src/domain'
import { builderId, commaSeparated } from '../builder-input'
import { ConditionEditor } from './ConditionEditor'
import { EditorSection } from './EditorSection'

const fieldTypes: Field['type'][] = [
  'text',
  'number',
  'date',
  'dropdown',
  'checkbox',
  'radio',
  'file',
  'group',
  'calculated',
]
export function FieldsEditor({
  fields,
  update,
  child = false,
}: {
  fields: Field[]
  update: (fields: Field[]) => void
  child?: boolean
}) {
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const types = child ? fieldTypes.filter((type) => type !== 'group') : fieldTypes
  function move(from: number, to: number) {
    if (to < 0 || to >= fields.length || from === to) return
    const ordered = [...fields]
    ordered.splice(to, 0, ordered.splice(from, 1)[0])
    update(ordered)
  }
  return (
    <div className="stack">
      {fields.map((field, index) => {
        const mutate = (patch: Partial<Field>) =>
          update(fields.map((item, i) => (i === index ? { ...item, ...patch } : item)))
        const keys = fields.slice(0, index).map((item) => item.key)
        return (
          <div
            key={index}
            className={'field-sort-item' + (over === index && drag !== index ? ' drop-target' : '')}
            onDragOver={(e) => {
              if (drag === null) return
              e.preventDefault()
              e.stopPropagation()
              e.dataTransfer.dropEffect = 'move'
              setOver(index)
            }}
            onDrop={(e) => {
              if (drag === null) return
              e.preventDefault()
              e.stopPropagation()
              move(drag, index)
              setDrag(null)
              setOver(null)
            }}
          >
            <div className="field-sort">
              <span
                className="grip"
                title="Drag to reorder"
                draggable
                onDragStart={(e) => {
                  e.stopPropagation()
                  e.dataTransfer.setData('text/plain', String(index))
                  e.dataTransfer.effectAllowed = 'move'
                  setDrag(index)
                }}
                onDragEnd={() => {
                  setDrag(null)
                  setOver(null)
                }}
              >
                ⠿
              </span>
              <EditorSection
                title={field.label || 'Untitled field'}
                description={field.type + (field.required ? ' · Required' : '')}
              >
                <div className="row editor-actions">
                  <button
                    className="quiet"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    Move up
                  </button>
                  <button
                    className="quiet"
                    disabled={index === fields.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    Move down
                  </button>
                  <button
                    className="quiet"
                    onClick={() => update(fields.filter((_, i) => index !== i))}
                  >
                    Remove
                  </button>
                </div>
                <div className="form-grid">
                  <label>
                    Label
                    <input
                      value={field.label}
                      onChange={(e) => mutate({ label: e.target.value })}
                    />
                  </label>
                  <label>
                    Field key
                    <input value={field.key} onChange={(e) => mutate({ key: e.target.value })} />
                  </label>
                  <label>
                    Type
                    <select
                      value={field.type}
                      onChange={(e) => mutate({ type: e.target.value as Field['type'] })}
                    >
                      {types.map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={!!field.required}
                      onChange={(e) => mutate({ required: e.target.checked })}
                    />{' '}
                    Always required
                  </label>
                  {['dropdown', 'radio'].includes(field.type) && (
                    <label className="wide">
                      Choices, comma-separated
                      <input
                        key={index + field.key}
                        defaultValue={field.options?.join(', ')}
                        onChange={(e) => mutate({ options: commaSeparated(e.target.value) })}
                      />
                    </label>
                  )}
                  {['number', 'calculated'].includes(field.type) && (
                    <>
                      <label>
                        Minimum
                        <input
                          type="number"
                          value={field.min ?? ''}
                          onChange={(e) =>
                            mutate({
                              min: e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label>
                        Maximum
                        <input
                          type="number"
                          value={field.max ?? ''}
                          onChange={(e) =>
                            mutate({
                              max: e.target.value === '' ? undefined : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    </>
                  )}
                  {field.type === 'calculated' && (
                    <fieldset className="wide">
                      <legend>Sum of earlier numeric fields</legend>
                      {fields
                        .slice(0, index)
                        .filter((prior) => ['number', 'calculated'].includes(prior.type))
                        .map((prior) => (
                          <label className="inline" key={prior.key}>
                            <input
                              type="checkbox"
                              checked={field.sum?.includes(prior.key) ?? false}
                              onChange={(e) =>
                                mutate({
                                  sum: e.target.checked
                                    ? [...(field.sum ?? []), prior.key]
                                    : field.sum?.filter((key) => key !== prior.key),
                                })
                              }
                            />
                            {prior.label}
                          </label>
                        ))}
                    </fieldset>
                  )}
                </div>
                <ConditionEditor
                  label="Show when"
                  value={field.visibleWhen}
                  keys={keys}
                  onChange={(visibleWhen) => mutate({ visibleWhen })}
                />
                <ConditionEditor
                  label="Require when"
                  value={field.requiredWhen}
                  keys={keys}
                  onChange={(requiredWhen) => mutate({ requiredWhen })}
                />
                {field.type === 'group' && (
                  <FieldsEditor
                    child
                    fields={field.fields ?? []}
                    update={(children) => mutate({ fields: children })}
                  />
                )}
              </EditorSection>
            </div>
          </div>
        )
      })}
      <button
        className="secondary fit"
        onClick={() =>
          update([...fields, { key: 'field_' + builderId(), label: 'New field', type: 'text' }])
        }
      >
        Add field
      </button>
    </div>
  )
}
