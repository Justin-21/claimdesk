import type { Condition } from '../../src/domain'

export function ConditionEditor({
  label,
  value,
  keys,
  onChange,
}: {
  label: string
  value?: Condition
  keys: string[]
  onChange: (value?: Condition) => void
}) {
  const raw = value?.value
  const kind =
    typeof raw === 'number' || value?.op === 'gt' || value?.op === 'lt'
      ? 'number'
      : typeof raw === 'boolean'
        ? 'boolean'
        : 'text'
  return (
    <div className="condition">
      <label>
        {label}
        <select
          value={value?.field ?? ''}
          onChange={(e) =>
            onChange(
              e.target.value
                ? { field: e.target.value, op: value?.op ?? 'eq', value: value?.value ?? '' }
                : undefined
            )
          }
        >
          <option value="">Always</option>
          {value && !keys.includes(value.field) && <option>{value.field}</option>}
          {keys.map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
      </label>
      {value && (
        <>
          <label>
            Operator
            <select
              value={value.op}
              onChange={(e) => {
                const op = e.target.value as Condition['op']
                onChange({
                  ...value,
                  op,
                  value: op === 'gt' || op === 'lt' ? Number(raw) || 0 : raw,
                })
              }}
            >
              <option value="eq">Equals</option>
              <option value="gt">Greater than</option>
              <option value="lt">Less than</option>
              <option value="present">Has a value</option>
            </select>
          </label>
          {value.op !== 'present' && (
            <>
              {value.op === 'eq' && (
                <label>
                  Value type
                  <select
                    value={kind}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        value:
                          e.target.value === 'number'
                            ? 0
                            : e.target.value === 'boolean'
                              ? true
                              : '',
                      })
                    }
                  >
                    <option>text</option>
                    <option>number</option>
                    <option>boolean</option>
                  </select>
                </label>
              )}
              <label>
                Value
                {kind === 'boolean' ? (
                  <select
                    value={String(raw)}
                    onChange={(e) => onChange({ ...value, value: e.target.value === 'true' })}
                  >
                    <option>true</option>
                    <option>false</option>
                  </select>
                ) : (
                  <input
                    type={kind}
                    value={String(raw ?? '')}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        value: kind === 'number' ? Number(e.target.value) : e.target.value,
                      })
                    }
                  />
                )}
              </label>
            </>
          )}
        </>
      )}
    </div>
  )
}
