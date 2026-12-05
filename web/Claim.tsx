import { useEffect, useState, type FormEvent } from 'react'
import { canReviewStage, check, evaluate, type Answers } from '../src/domain'
import { ApiError, api, download } from './api'
import { DynamicForm } from './Form'
import { ClaimActivity } from './components/ClaimActivity'
import { ClaimEvidence } from './components/ClaimEvidence'
import { StatusBadge } from './components/ui'
import { date, money, roles, type ClaimView, type Person } from './types'

export function ClaimDetail({
  id,
  person,
  back,
}: {
  id: string
  person: Person
  back: () => void
}) {
  const [claim, setClaim] = useState<ClaimView>()
  const [answers, setAnswers] = useState<Answers>({})
  const [amount, setAmount] = useState('')
  const [approved, setApproved] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [alert, setAlert] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  async function load(reset: boolean) {
    const next = await api<ClaimView>('/claims/' + id)
    setClaim(next)
    if (reset) {
      setAnswers(next.answers)
      setAmount(String(next.amount || ''))
      setApproved(String(next.amount))
    }
  }
  useEffect(() => {
    void load(true).catch((error) => setAlert(error.message))
  }, [id])
  async function action(work: () => Promise<unknown>, message: string, reset = false) {
    setAlert('')
    setNotice('')
    setBusy(true)
    try {
      await work()
      await load(reset)
      setNotice(message)
    } catch (error) {
      setAlert((error as Error).message)
      if (error instanceof ApiError && error.errors) setErrors(error.errors)
    } finally {
      setBusy(false)
    }
  }
  if (!claim)
    return (
      <>
        <button className="quiet" onClick={back}>
          ← Claims
        </button>
        <p role="status">{alert || 'Loading claim…'}</p>
      </>
    )
  const path = '/claims/' + id
  const editable = person.role === 'customer' && ['draft', 'information'].includes(claim.status)
  const active = claim.stages?.[claim.stage ?? 0]
  const canReview = canReviewStage(claim.status, active, person)
  const result = evaluate(claim.definition.fields, answers)
  const values = {
    ...result.answers,
    claim_amount: Number(amount),
    insurance_type: claim.productName,
  }
  const documents = [
    ...new Set([
      ...claim.definition.documents,
      ...(claim.definition.documentRules ?? [])
        .filter((rule) => check(rule.when, values))
        .map((rule) => rule.document),
    ]),
  ]
  function save(submit: boolean) {
    setErrors({})
    setNotice('')
    setAlert('')
    if (submit && claim) {
      const local = { ...result.errors }
      if (!(Number(amount) > 0) || Number(amount) > claim.definition.limit)
        local.claim_amount = 'Enter a positive amount within the coverage limit'
      if (!check(claim.definition.eligibility, values))
        local.eligibility = 'This claim does not meet the eligibility rule'
      for (const name of documents)
        if (!claim.evidence.some((file) => file.label === name && file.status !== 'rejected'))
          local['document: ' + name] = 'Upload this document'
      if (Object.keys(local).length) {
        setErrors(local)
        setAlert('Review the highlighted requirements')
        return
      }
    }
    void action(
      () =>
        api(path, 'PUT', {
          amount: Number(amount),
          answers,
          submit,
          revision: claim?.revision,
          version: claim?.version,
        }),
      submit ? 'Claim submitted' : 'Draft changes saved',
      submit
    )
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    data.set('revision', String(claim?.revision))
    void action(async () => {
      await api(path + '/evidence', 'POST', data)
      form.reset()
    }, 'Evidence uploaded')
  }
  return (
    <div className="stack">
      <button className="quiet fit" onClick={back}>
        ← Claims
      </button>
      <div className="page-header">
        <div>
          <div className="eyebrow">Claim • {id.slice(-8).toUpperCase()}</div>
          <h1>{claim.productName} claim</h1>
        </div>
        <StatusBadge status={claim.status} />
      </div>
      {alert && (
        <div className="alert" role="alert">
          {alert}
          {alert.includes('Reload') && (
            <button
              className="quiet"
              onClick={() =>
                void load(true)
                  .then(() => setAlert(''))
                  .catch((error) => setAlert(error.message))
              }
            >
              Reload claim
            </button>
          )}
        </div>
      )}
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      <div className="detail-grid">
        <div className="stack">
          <section className="panel stack">
            <div className="row spread">
              <h2>Claim details</h2>
              <span className="muted">Version {claim.version}</span>
            </div>
            <div className="form-grid">
              <label>
                Requested amount (INR)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!editable || busy}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                {errors.claim_amount && <small className="error">{errors.claim_amount}</small>}
              </label>
              <div className="muted">
                Coverage limit <strong>{money(claim.definition.limit)}</strong>
              </div>
            </div>
            {errors.eligibility && <small className="error">{errors.eligibility}</small>}
            <DynamicForm
              fields={claim.definition.fields}
              answers={answers}
              update={setAnswers}
              evidence={claim.evidence}
              disabled={!editable || busy}
              errors={errors}
            />
            {editable && (
              <div className="row">
                <button className="secondary" disabled={busy} onClick={() => save(false)}>
                  Save changes
                </button>
                <button disabled={busy} onClick={() => save(true)}>
                  Submit claim
                </button>
              </div>
            )}
          </section>
          <ClaimEvidence
            evidence={claim.evidence}
            revision={claim.revision}
            documents={documents}
            errors={errors}
            editable={editable}
            canReview={canReview}
            busy={busy}
            onUpload={upload}
            onDownload={(fileId, name) =>
              void download(path + '/evidence/' + fileId, name).catch((error) =>
                setAlert(error.message)
              )
            }
            onReview={(fileId, status, comment) =>
              void action(
                () =>
                  api(path + '/evidence/' + fileId, 'PATCH', {
                    revision: claim.revision,
                    status,
                    comment,
                  }),
                'Evidence review saved'
              )
            }
          />
        </div>
        <div className="stack">
          <section className="panel stack">
            <h2>Approval workflow</h2>
            <ol className="timeline">
              {(claim.stages ?? claim.definition.stages).map((stage, index) => (
                <li
                  className={
                    active?.id === stage.id && ['pending', 'information'].includes(claim.status)
                      ? 'current'
                      : ''
                  }
                  key={stage.id}
                >
                  <strong>{stage.label}</strong>
                  <small>
                    {stage.seniorOnly ? 'Senior reviewer' : roles[stage.role]} · {stage.hours} h
                    {!claim.stages && stage.when ? ' · Conditional' : ''}
                  </small>
                </li>
              ))}
            </ol>
            {claim.deadline && ['pending', 'information'].includes(claim.status) && (
              <p>Due {date(claim.deadline)}</p>
            )}
            {claim.approvedAmount != null && (
              <p>
                Approved amount <strong>{money(claim.approvedAmount)}</strong>
              </p>
            )}
            {canReview && (
              <div className="stack">
                <label>
                  Decision note
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={2000}
                  />
                </label>
                {claim.stage === (claim.stages?.length ?? 0) - 1 && (
                  <label>
                    Approved amount (INR)
                    <input
                      type="number"
                      value={approved}
                      onChange={(e) => setApproved(e.target.value)}
                    />
                  </label>
                )}
                <div className="row">
                  {[
                    'approve',
                    'information',
                    ...(active?.allowReject === false ? [] : ['reject']),
                  ].map((decision) => (
                    <button
                      key={decision}
                      className={decision === 'approve' ? '' : 'secondary'}
                      disabled={busy}
                      onClick={() =>
                        void action(async () => {
                          await api(path + '/decision', 'POST', {
                            action: decision,
                            note,
                            revision: claim.revision,
                            approvedAmount: approved === '' ? undefined : Number(approved),
                          })
                          setNote('')
                        }, 'Decision recorded')
                      }
                    >
                      {decision === 'approve'
                        ? claim.stage === (claim.stages?.length ?? 0) - 1
                          ? 'Approve'
                          : 'Forward'
                        : decision === 'information'
                          ? 'Request information'
                          : 'Reject'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
          <ClaimActivity events={claim.events} />
        </div>
      </div>
    </div>
  )
}
