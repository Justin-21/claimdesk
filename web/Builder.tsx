import { useState } from 'react'
import { validateDefinition, type Condition, type Field } from '../src/domain'
import { api } from './api'
import type { ProductView } from './types'

const fieldTypes: Field['type'][] = ['text', 'number', 'date', 'dropdown', 'checkbox', 'radio', 'file', 'group', 'calculated']
const identifier = () => crypto.randomUUID().slice(0, 8)
const list = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean)
function ConditionEditor({ label, value, keys, onChange }: {
  label: string; value?: Condition; keys: string[]; onChange: (value?: Condition) => void
}) {
  const raw = value?.value
  const kind = typeof raw === 'number' || value?.op === 'gt' || value?.op === 'lt' ? 'number' : typeof raw === 'boolean' ? 'boolean' : 'text'
  return <div className="condition">
    <label>{label}<select value={value?.field ?? ''} onChange={e => onChange(e.target.value ? { field: e.target.value, op: value?.op ?? 'eq', value: value?.value ?? '' } : undefined)}>
      <option value="">Always</option>{value && !keys.includes(value.field) && <option>{value.field}</option>}
      {keys.map(key => <option key={key}>{key}</option>)}
    </select></label>
    {value && <><label>Operator<select value={value.op} onChange={e => {
      const op = e.target.value as Condition['op']
      onChange({ ...value, op, value: op === 'gt' || op === 'lt' ? Number(raw) || 0 : raw })
    }}><option value="eq">Equals</option><option value="gt">Greater than</option><option value="lt">Less than</option><option value="present">Has a value</option></select></label>
    {value.op !== 'present' && <>
      {value.op === 'eq' && <label>Value type<select value={kind} onChange={e => onChange({ ...value, value: e.target.value === 'number' ? 0 : e.target.value === 'boolean' ? true : '' })}><option>text</option><option>number</option><option>boolean</option></select></label>}
      <label>Value{kind === 'boolean' ? <select value={String(raw)} onChange={e => onChange({ ...value, value: e.target.value === 'true' })}><option>true</option><option>false</option></select>
        : <input type={kind} value={String(raw ?? '')} onChange={e => onChange({ ...value, value: kind === 'number' ? Number(e.target.value) : e.target.value })} />}</label>
    </>}</>}
  </div>
}
function FieldsEditor({ fields, update, child = false }: { fields: Field[]; update: (fields: Field[]) => void; child?: boolean }) {
  const [drag, setDrag] = useState<number | null>(null)
  const types = child ? fieldTypes.filter(type => type !== 'group') : fieldTypes
  function move(from: number, to: number) {
    if (to < 0 || to >= fields.length || from === to) return
    const ordered = [...fields]
    ordered.splice(to, 0, ordered.splice(from, 1)[0])
    update(ordered)
  }
  return <div className="stack">{fields.map((field, index) => {
    const mutate = (patch: Partial<Field>) => update(fields.map((item, i) => i === index ? { ...item, ...patch } : item))
    const keys = fields.slice(0, index).map(item => item.key)
    return <div key={index} className="builder-item" onDragOver={e => { if (drag !== null) e.preventDefault() }} onDrop={e => {
      if (drag === null) return
      e.preventDefault(); e.stopPropagation(); move(drag, index); setDrag(null)
    }}>
      <div className="row spread">
        <strong className="grip" draggable onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData('text/plain', String(index)); setDrag(index) }} onDragEnd={() => setDrag(null)}>⠿ {field.label}</strong>
        <div className="row"><button className="quiet" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label="Move field up">↑</button>
          <button className="quiet" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} aria-label="Move field down">↓</button>
          <button className="quiet" onClick={() => update(fields.filter((_, i) => index !== i))}>Remove</button></div>
      </div>
      <div className="form-grid">
        <label>Label<input value={field.label} onChange={e => mutate({ label: e.target.value })} /></label>
        <label>Field key<input value={field.key} onChange={e => mutate({ key: e.target.value })} /></label>
        <label>Type<select value={field.type} onChange={e => mutate({ type: e.target.value as Field['type'] })}>{types.map(type => <option key={type}>{type}</option>)}</select></label>
        <label className="inline"><input type="checkbox" checked={!!field.required} onChange={e => mutate({ required: e.target.checked })} /> Always required</label>
        {['dropdown', 'radio'].includes(field.type) && <label className="wide">Choices, comma-separated<input key={index + field.key} defaultValue={field.options?.join(', ')} onChange={e => mutate({ options: list(e.target.value) })} /></label>}
        {['number', 'calculated'].includes(field.type) && <>
          <label>Minimum<input type="number" value={field.min ?? ''} onChange={e => mutate({ min: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label>Maximum<input type="number" value={field.max ?? ''} onChange={e => mutate({ max: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
        </>}
        {field.type === 'calculated' && <fieldset className="wide"><legend>Sum of earlier numeric fields</legend>
          {fields.slice(0, index).filter(prior => ['number', 'calculated'].includes(prior.type)).map(prior => <label className="inline" key={prior.key}>
            <input type="checkbox" checked={field.sum?.includes(prior.key) ?? false} onChange={e => mutate({ sum: e.target.checked ? [...(field.sum ?? []), prior.key] : field.sum?.filter(key => key !== prior.key) })} />{prior.label}
          </label>)}
        </fieldset>}
      </div>
      <ConditionEditor label="Show when" value={field.visibleWhen} keys={keys} onChange={visibleWhen => mutate({ visibleWhen })} />
      <ConditionEditor label="Require when" value={field.requiredWhen} keys={keys} onChange={requiredWhen => mutate({ requiredWhen })} />
      {field.type === 'group' && <FieldsEditor child fields={field.fields ?? []} update={children => mutate({ fields: children })} />}
    </div>
  })}<button className="secondary fit" onClick={() => update([...fields, { key: 'field_' + identifier(), label: 'New field', type: 'text' }])}>Add field</button></div>
}
export function Builder({ initial, changed }: { initial: ProductView; changed: (product: ProductView) => void }) {
  const [product, setProduct] = useState(initial)
  const [draft, setDraft] = useState(initial.draft)
  const [tab, setTab] = useState('Form')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const keys = [...new Set(['claim_amount', 'insurance_type', ...draft.fields.map(field => field.key)])]
  async function save(publish: boolean) {
    setBusy(true); setError(''); setNotice('')
    try {
      validateDefinition(draft)
      let updated = await api<ProductView>('/products/' + product._id, 'PUT', { draft, revision: product.revision })
      setProduct(updated); changed(updated)
      if (publish) {
        updated = await api<ProductView>('/products/' + product._id + '/publish', 'POST', { revision: updated.revision })
        setProduct(updated); changed(updated)
      }
      setNotice(publish ? 'Published version ' + updated.version : 'Draft saved')
    } catch (error) { setError((error as Error).message) } finally { setBusy(false) }
  }
  return <section className="panel stack">
    <div className="row spread"><div><h2>{product.name}</h2><p className="muted">{product.version ? 'Published version ' + product.version : 'Awaiting first publication'}</p></div>
      <div className="row"><button className="secondary" disabled={busy} onClick={() => void save(false)}>Save draft</button><button disabled={busy} onClick={() => void save(true)}>Publish version</button></div></div>
    {error && <div className="alert" role="alert">{error}</div>}{notice && <div className="success" role="status">{notice}</div>}
    <nav className="tabs" aria-label="Product settings">{['Form', 'Workflow', 'Coverage'].map(name => <button className={tab === name ? 'selected' : 'quiet'} key={name} onClick={() => setTab(name)}>{name}</button>)}</nav>
    {tab === 'Form' && <FieldsEditor fields={draft.fields} update={fields => setDraft({ ...draft, fields })} />}
    {tab === 'Workflow' && <div className="stack">{draft.stages.map((stage, index) => {
      const mutate = (patch: Partial<typeof stage>) => setDraft({ ...draft, stages: draft.stages.map((item, i) => i === index ? { ...item, ...patch } : item) })
      const move = (direction: number) => {
        const stages = [...draft.stages]
        ;[stages[index], stages[index + direction]] = [stages[index + direction], stages[index]]
        setDraft({ ...draft, stages })
      }
      return <div className="builder-item" key={stage.id}><div className="row spread"><strong>{index + 1}. {stage.label}</strong><div className="row">
        <button className="quiet" aria-label="Move stage up" disabled={index === 0} onClick={() => move(-1)}>↑</button>
        <button className="quiet" aria-label="Move stage down" disabled={index === draft.stages.length - 1} onClick={() => move(1)}>↓</button>
        <button className="quiet" onClick={() => setDraft({ ...draft, stages: draft.stages.filter(item => item.id !== stage.id) })}>Remove</button>
      </div></div><div className="form-grid">
        <label>Stage name<input value={stage.label} onChange={e => mutate({ label: e.target.value })} /></label>
        <label>Assigned role<select value={stage.role} onChange={e => mutate({ role: e.target.value as typeof stage.role, escalateTo: undefined })}><option value="officer">Claims Officer</option><option value="reviewer">Reviewer</option></select></label>
        <label>Deadline in hours<input type="number" min="1" value={stage.hours} onChange={e => mutate({ hours: Number(e.target.value) })} /></label>
        <label className="inline"><input type="checkbox" checked={stage.allowReject !== false} onChange={e => mutate({ allowReject: e.target.checked })} /> Can reject</label>
        <label>Escalate after deadline<select value={stage.escalateTo ?? ''} onChange={e => mutate({ escalateTo: (e.target.value || undefined) as typeof stage.escalateTo })}>
          <option value="">Keep current assignment</option>
          {stage.role !== 'officer' && <option value="officer">Claims Officer</option>}
          {stage.role !== 'reviewer' && <option value="reviewer">Reviewer</option>}
        </select></label>
      </div><ConditionEditor label="Include stage when" value={stage.when} keys={keys} onChange={when => mutate({ when })} /></div>
    })}<button className="secondary fit" onClick={() => setDraft({ ...draft, stages: [...draft.stages, { id: identifier(), label: 'New stage', role: 'reviewer', hours: 48 }] })}>Add stage</button></div>}
    {tab === 'Coverage' && <div className="stack">
      <div className="form-grid"><label>Coverage limit (INR)<input type="number" value={draft.limit} onChange={e => setDraft({ ...draft, limit: Number(e.target.value) })} /></label>
      <label>Required document labels, comma-separated<input defaultValue={draft.documents.join(', ')} onChange={e => setDraft({ ...draft, documents: list(e.target.value) })} /></label></div>
      <ConditionEditor label="Eligible when" value={draft.eligibility} keys={keys} onChange={eligibility => setDraft({ ...draft, eligibility })} />
      <h3>Conditional document requirements</h3>
      {(draft.documentRules ?? []).map((rule, index) => {
        const update = (patch: Partial<typeof rule>) => setDraft({ ...draft, documentRules: draft.documentRules?.map((item, i) => i === index ? { ...item, ...patch } : item) })
        return <div key={index} className="builder-item">
          <label>Document label<input value={rule.document} onChange={e => update({ document: e.target.value })} /></label>
          <ConditionEditor label="Require document when" value={rule.when} keys={keys} onChange={when => update({ when })} />
          <button className="quiet" onClick={() => setDraft({ ...draft, documentRules: draft.documentRules?.filter((_, i) => index !== i) })}>Remove rule</button>
        </div>
      })}
      <button className="secondary fit" onClick={() => setDraft({ ...draft, documentRules: [...(draft.documentRules ?? []), { document: '', when: { field: 'claim_amount', op: 'gt', value: 10000 } }] })}>Add document rule</button>
    </div>}
  </section>
}
