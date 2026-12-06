import { useState } from 'react'
import { check, evaluate, requiredDocuments, type Answers, type Definition } from '../../src/domain'
import { DynamicForm } from '../Form'

export function FormPreview({
  definition,
  productName,
}: {
  definition: Definition
  productName: string
}) {
  const [answers, setAnswers] = useState<Answers>({})
  const [amount, setAmount] = useState('')
  const [checked, setChecked] = useState(false)
  const result = evaluate(definition.fields, answers)
  const facts = { ...result.answers, claim_amount: Number(amount), insurance_type: productName }
  const documents = requiredDocuments(definition, facts)
  const eligible = check(definition.eligibility, facts)
  const withinCoverage = Number(amount) > 0 && Number(amount) <= definition.limit

  return (
    <section className="form-preview stack" aria-label="Customer form preview">
      <div>
        <h3>{productName} claim</h3>
        <p className="muted">Try sample answers to see how the draft responds.</p>
      </div>
      <label>
        Requested amount (INR)
        <input
          type="number"
          value={amount}
          min="0"
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      <DynamicForm
        fields={definition.fields}
        answers={answers}
        update={setAnswers}
        evidence={[]}
        errors={checked ? result.errors : {}}
      />
      {!!documents.length && (
        <div>
          <h3>Supporting evidence</h3>
          <ul className="requirements">
            {documents.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      )}
      <button type="button" className="secondary fit" onClick={() => setChecked(true)}>
        Check sample answers
      </button>
      {checked && (
        <p
          role="status"
          className={
            eligible && withinCoverage && !Object.keys(result.errors).length ? 'success' : 'alert'
          }
        >
          {!eligible
            ? 'This example does not meet the eligibility rule.'
            : !withinCoverage
              ? 'Enter an amount within the coverage limit.'
              : Object.keys(result.errors).length
                ? 'Check the highlighted fields.'
                : 'Sample answers pass validation.'}
        </p>
      )}
    </section>
  )
}
