import { evaluate, type Answers, type Field } from '../src/domain'
import type { Evidence } from '../src/store'
export function DynamicForm({
  fields,
  answers,
  update,
  evidence,
  disabled,
  errors,
  prefix = '',
}: {
  fields: Field[]
  answers: Answers
  update: (answers: Answers) => void
  evidence: Evidence[]
  disabled?: boolean
  errors: Record<string, string>
  prefix?: string
}) {
  const result = evaluate(fields, answers, prefix)
  return (
    <div className="form-grid">
      {fields
        .filter((field) => result.visible.includes(field.key))
        .map((field) => {
          const path = prefix + field.key
          const value = answers[field.key]
          const set = (next: Answers[string]) => update({ ...answers, [field.key]: next })
          const rows = Array.isArray(value) ? (value as Answers[]) : []
          if (field.type === 'group')
            return (
              <fieldset className="wide" key={field.key}>
                <legend>{field.label}</legend>
                {rows.map((row, index) => (
                  <div className="repeat" key={index}>
                    <DynamicForm
                      fields={field.fields ?? []}
                      answers={row}
                      update={(next) => set(rows.map((item, i) => (i === index ? next : item)))}
                      evidence={evidence}
                      disabled={disabled}
                      errors={errors}
                      prefix={path + '.' + index + '.'}
                    />
                    {!disabled && (
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => set(rows.filter((_, i) => i !== index))}
                      >
                        Remove row
                      </button>
                    )}
                  </div>
                ))}
                {!disabled && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={rows.length >= 30}
                    onClick={() => set([...rows, {}])}
                  >
                    Add row
                  </button>
                )}
                {errors[path] && <small className="error">{errors[path]}</small>}
              </fieldset>
            )
          if (field.type === 'radio')
            return (
              <fieldset key={field.key}>
                <legend>{field.label}</legend>
                {field.options?.map((option) => (
                  <label className="inline" key={option}>
                    <input
                      type="radio"
                      name={path}
                      checked={value === option}
                      disabled={disabled}
                      onChange={() => set(option)}
                    />
                    {option}
                  </label>
                ))}
                {errors[path] && <small className="error">{errors[path]}</small>}
              </fieldset>
            )
          return (
            <label key={field.key}>
              <span>
                {field.label}
                {field.required && (
                  <span className="required-mark" aria-hidden="true">
                    {' '}
                    *
                  </span>
                )}
              </span>
              {field.type === 'calculated' ? (
                <output>{String(result.answers[field.key] ?? '—')}</output>
              ) : field.type === 'checkbox' ? (
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={value === true}
                  onChange={(e) => set(e.target.checked)}
                />
              ) : field.type === 'dropdown' || field.type === 'file' ? (
                <select
                  disabled={disabled}
                  value={String(value ?? '')}
                  onChange={(e) => set(e.target.value)}
                >
                  <option value="">
                    {field.type === 'file' ? 'Select uploaded evidence' : 'Select an option'}
                  </option>
                  {(field.type === 'file'
                    ? evidence
                        .filter((item) => item.status !== 'rejected' || item.id === value)
                        .map((item) => [item.id, item.label + ' · ' + item.name])
                    : (field.options?.map((option) => [option, option]) ?? [])
                  ).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type}
                  step={field.type === 'number' ? 'any' : undefined}
                  disabled={disabled}
                  value={String(value ?? '')}
                  onChange={(e) =>
                    set(
                      field.type === 'number' && e.target.value
                        ? Number(e.target.value)
                        : e.target.value
                    )
                  }
                />
              )}
              {errors[path] && <small className="error">{errors[path]}</small>}
            </label>
          )
        })}
    </div>
  )
}
