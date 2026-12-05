export type Role = 'super' | 'admin' | 'officer' | 'reviewer' | 'customer'
export type Answer = string | number | boolean | Record<string, unknown>[]
export type Answers = Record<string, Answer>
export type Condition = {
  field: string
  op: 'eq' | 'gt' | 'lt' | 'present'
  value?: string | number | boolean
}
export type Field = {
  key: string
  label: string
  type:
    'text' | 'number' | 'date' | 'dropdown' | 'checkbox' | 'radio' | 'file' | 'group' | 'calculated'
  required?: boolean
  visibleWhen?: Condition
  requiredWhen?: Condition
  options?: string[]
  min?: number
  max?: number
  fields?: Field[]
  sum?: string[]
}
export type Stage = {
  id: string
  label: string
  role: 'officer' | 'reviewer'
  when?: Condition
  hours: number
  allowReject?: boolean
  seniorOnly?: boolean
  requiresVerifiedEvidence?: boolean
  escalateTo?: 'officer' | 'reviewer'
}
export type Definition = {
  fields: Field[]
  stages: Stage[]
  limit: number
  documents: string[]
  eligibility?: Condition
  documentRules?: { when?: Condition; document: string }[]
}
export type Status = 'draft' | 'pending' | 'information' | 'approved' | 'rejected'
export function check(condition: Condition | undefined, values: Record<string, unknown>): boolean {
  if (!condition) return true
  const value = values[condition.field]
  switch (condition.op) {
    case 'eq':
      return value === condition.value
    case 'gt':
      return (
        typeof value === 'number' && typeof condition.value === 'number' && value > condition.value
      )
    case 'lt':
      return (
        typeof value === 'number' && typeof condition.value === 'number' && value < condition.value
      )
    case 'present':
      return value !== undefined && value !== null && value !== ''
    default:
      return false
  }
}
function validateCondition(condition: Condition | undefined, keys: Set<string>) {
  if (
    condition &&
    (!keys.has(condition.field) || !['eq', 'gt', 'lt', 'present'].includes(condition.op))
  ) {
    throw new Error('Conditions must reference an available field and use a supported operator')
  }
}
export function validateFields(fields: Field[], nested = false) {
  if (!Array.isArray(fields) || fields.length > 60) throw new Error('Invalid field list')
  const keys = new Set<string>()
  for (const field of fields) {
    if (
      !/^[a-z][a-z0-9_]{0,39}$/.test(field.key) ||
      ['constructor', 'prototype'].includes(field.key) ||
      keys.has(field.key) ||
      !field.label?.trim()
    )
      throw new Error('Field keys must be unique and labels are required')
    if (
      ![
        'text',
        'number',
        'date',
        'dropdown',
        'checkbox',
        'radio',
        'file',
        'group',
        'calculated',
      ].includes(field.type)
    )
      throw new Error('Unsupported field type')
    validateCondition(field.visibleWhen, keys)
    validateCondition(field.requiredWhen, keys)
    if (
      field.type === 'calculated' &&
      (!field.sum?.length ||
        field.sum.some(
          (key) =>
            !keys.has(key) ||
            !fields.some(
              (previous) => previous.key === key && ['number', 'calculated'].includes(previous.type)
            )
        ))
    )
      throw new Error('Calculations must reference earlier numeric fields')
    if (
      ['dropdown', 'radio'].includes(field.type) &&
      (!Array.isArray(field.options) ||
        !field.options.length ||
        field.options.some((option) => typeof option !== 'string' || !option.trim()))
    )
      throw new Error('Choice fields require options')
    if (field.type === 'group') {
      if (nested || !field.fields?.length)
        throw new Error('Repeatable groups require child fields and cannot nest')
      validateFields(field.fields, true)
    }
    if (
      (field.min !== undefined && !Number.isFinite(field.min)) ||
      (field.max !== undefined && !Number.isFinite(field.max)) ||
      (field.min ?? -Infinity) > (field.max ?? Infinity)
    )
      throw new Error('Invalid field range')
    keys.add(field.key)
  }
  return keys
}
export function validateDefinition(definition: Definition) {
  const keys = validateFields(definition.fields)
  if (!Number.isFinite(definition.limit) || definition.limit <= 0)
    throw new Error('A positive coverage limit is required')
  if (
    !Array.isArray(definition.documents) ||
    definition.documents.some((document) => typeof document !== 'string' || !document.trim())
  )
    throw new Error('Invalid document requirements')
  if (
    !Array.isArray(definition.stages) ||
    !definition.stages.length ||
    definition.stages.length > 20 ||
    !definition.stages.some((stage) => !stage.when)
  )
    throw new Error('Include at least one unconditional review stage')
  keys.add('claim_amount')
  keys.add('insurance_type')
  const ids = new Set<string>()
  for (const stage of definition.stages) {
    if (
      !stage.id?.trim() ||
      ids.has(stage.id) ||
      !stage.label?.trim() ||
      !['reviewer', 'officer'].includes(stage.role) ||
      !Number.isFinite(stage.hours) ||
      stage.hours <= 0 ||
      stage.hours > 8760
    )
      throw new Error('Invalid workflow stage')
    if (
      stage.escalateTo &&
      (!['officer', 'reviewer'].includes(stage.escalateTo) || stage.escalateTo === stage.role)
    )
      throw new Error('Choose a different escalation role')
    if (stage.seniorOnly && (stage.role !== 'reviewer' || stage.escalateTo))
      throw new Error('Senior approval requires a reviewer stage without role reassignment')
    validateCondition(stage.when, keys)
    ids.add(stage.id)
  }
  validateCondition(definition.eligibility, keys)
  for (const rule of definition.documentRules ?? []) {
    if (!rule.document?.trim()) throw new Error('Document rules require a document label')
    validateCondition(rule.when, keys)
  }
}
export function evaluate(fields: Field[], raw: Record<string, unknown>, prefix = '') {
  const answers: Answers = {}
  const errors: Record<string, string> = {}
  const visible: string[] = []
  for (const field of fields) {
    if (!check(field.visibleWhen, answers)) continue
    visible.push(field.key)
    const key = prefix + field.key
    const value =
      field.type === 'calculated'
        ? field.sum?.reduce((total, source) => total + Number(answers[source] ?? 0), 0)
        : Object.hasOwn(raw, field.key)
          ? raw[field.key]
          : undefined
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      (Array.isArray(value) && !value.length)
    ) {
      if (field.required || (field.requiredWhen && check(field.requiredWhen, answers)))
        errors[key] = 'Required'
      continue
    }
    if (field.type === 'group') {
      if (
        !Array.isArray(value) ||
        value.length > 30 ||
        value.some((row) => !row || typeof row !== 'object' || Array.isArray(row))
      ) {
        errors[key] = 'Enter up to 30 rows'
        continue
      }
      answers[field.key] = value.map((row, index) => {
        const result = evaluate(field.fields ?? [], row, key + '.' + index + '.')
        Object.assign(errors, result.errors)
        return result.answers
      })
    } else {
      const valid =
        field.type === 'number' || field.type === 'calculated'
          ? typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= (field.min ?? -Infinity) &&
            value <= (field.max ?? Infinity)
          : field.type === 'checkbox'
            ? typeof value === 'boolean'
            : typeof value === 'string' &&
              value.length <= 4000 &&
              (field.type === 'date'
                ? /^\d{4}-\d{2}-\d{2}$/.test(value) &&
                  Number.isFinite(Date.parse(value)) &&
                  new Date(value).toISOString().slice(0, 10) === value
                : !['radio', 'dropdown'].includes(field.type) || field.options?.includes(value))
      if (!valid) errors[key] = 'Invalid value'
      else answers[field.key] = value as Answer
    }
  }
  return { answers, errors, visible }
}
export function route(definition: Definition, values: Record<string, unknown>) {
  return definition.stages.filter((stage) => check(stage.when, values))
}
export function authorizeReview(status: Status, assignedRole: Role | undefined, actorRole: Role) {
  return (
    status === 'pending' &&
    assignedRole === actorRole &&
    (actorRole === 'officer' || actorRole === 'reviewer')
  )
}

export function canReviewStage(
  status: Status,
  stage: Stage | undefined,
  actor: { role: Role; seniorReviewer?: boolean }
) {
  return (
    authorizeReview(status, stage?.role, actor.role) &&
    (!stage?.seniorOnly || actor.seniorReviewer === true)
  )
}

export function requiredDocuments(definition: Definition, values: Record<string, unknown>) {
  return [
    ...new Set([
      ...definition.documents,
      ...(definition.documentRules ?? [])
        .filter((rule) => check(rule.when, values))
        .map((rule) => rule.document),
    ]),
  ]
}
