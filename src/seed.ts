import { ObjectId } from 'mongodb'
import {
  client,
  indexes,
  orgs,
  users,
  products,
  claims,
  hashPassword,
  type Claim,
} from './store'
import { route, type Definition, type Role, type Status } from './domain'

const names = ['Aster Mutual', 'Juniper Assurance', 'Slate Cover']
const catalog = ['Vehicle', 'Property', 'Travel', 'Equipment', 'Pet']
const roles: Role[] = [
  'admin',
  'officer',
  'reviewer',
  'customer',
  'customer',
  'customer',
  'reviewer',
]
const statuses: Status[] = [
  'pending',
  'approved',
  'approved',
  'rejected',
  'information',
  'draft',
  'pending',
]
const hour = 3_600_000
const now = Date.now()
const demoPassword = hashPassword(process.env.DEMO_PASSWORD || 'ClaimdeskDemo!')
const id = (n: number) => new ObjectId(n.toString(16).padStart(24, '0'))

try {
  await client.connect()
  await indexes()
  await users.updateOne(
    { email: 'super@demo.example' },
    {
      $setOnInsert: {
        orgId: '',
        role: 'super',
        name: 'Platform Admin',
        email: 'super@demo.example',
        password: demoPassword,
      },
    },
    { upsert: true },
  )
  for (const [i, name] of names.entries()) {
    const org = id(100 + i)
    const orgId = org.toHexString()
    await orgs.updateOne(
      { _id: org },
      { $setOnInsert: { name } },
      { upsert: true },
    )
    for (const [j, role] of roles.entries()) {
      const suffix = j < 4 ? role : role + (j === 4 ? '2' : j === 5 ? '3' : '2')
      await users.updateOne(
        { _id: id(1000 + i * 10 + j) },
        {
          $setOnInsert: {
            orgId,
            role,
            name: [
              'Morgan Hale',
              'Sam Reed',
              'Avery Brooks',
              'Jamie Park',
              'Taylor Ellis',
              'Robin Shaw',
              'Drew Wells',
            ][j],
            email: suffix + '@' + ['aster', 'juniper', 'slate'][i] + '.example',
            password: demoPassword,
          },
        },
        { upsert: true },
      )
    }
    for (const [j, name] of catalog.entries()) {
      const product = id(2000 + i * 10 + j)
      const incident = [
        'Collision',
        'Water damage',
        'Cancellation',
        'Breakdown',
        'Injury',
      ][j]
      const definition: Definition = {
        limit: 25000 + j * 5000,
        documents: ['Proof of loss'],
        documentRules: [
          {
            when: { field: 'claim_amount', op: 'gt', value: 10000 },
            document: 'Itemized estimate',
          },
        ],
        fields: [
          {
            key: 'incident_date',
            label: 'Incident date',
            type: 'date',
            required: true,
          },
          {
            key: 'cause',
            label: 'Incident type',
            type: 'dropdown',
            options: [incident, 'Other'],
            required: true,
          },
          {
            key: 'other_cause',
            label: 'Describe the incident',
            type: 'text',
            required: true,
            visibleWhen: { field: 'cause', op: 'eq', value: 'Other' },
          },
          {
            key: 'reference',
            label: [
              'Registration number',
              'Property reference',
              'Booking reference',
              'Equipment serial number',
              'Pet policy number',
            ][j],
            type: 'text',
            required: true,
          },
          {
            key: 'items',
            label: 'Affected items',
            type: 'group',
            fields: [
              {
                key: 'description',
                label: 'Description',
                type: 'text',
                required: true,
              },
              {
                key: 'cost',
                label: 'Estimated cost',
                type: 'number',
                min: 0,
                required: true,
              },
            ],
          },
        ],
        stages: [
          {
            id: 'intake',
            label: 'Intake verification',
            role: 'officer',
            hours: 24,
          },
          {
            id: 'review',
            label: 'Coverage review',
            role: 'reviewer',
            hours: 48,
          },
          {
            id: 'high_value',
            label: 'High-value review',
            role: 'reviewer',
            hours: 12,
            when: { field: 'claim_amount', op: 'gt', value: 10000 },
          },
        ],
      }
      await products.updateOne(
        { _id: product },
        {
          $setOnInsert: {
            orgId,
            name,
            draft: definition,
            published: definition,
            version: 1,
            revision: 0,
          },
        },
        { upsert: true },
      )
      for (let k = 0; k < 7; k++) {
        const status = statuses[(k + j) % statuses.length]
        const createdAt = new Date(now - (4 + k * 21 + j * 8) * hour)
        const amount = 450 + j * 1375 + k * 2150
        const answers = {
          incident_date: createdAt.toISOString().slice(0, 10),
          cause: incident,
          reference: 'DEMO-' + j + k,
        }
        const stages = route(definition, {
          ...answers,
          claim_amount: amount,
          insurance_type: name,
        })
        const stage = status === 'approved' ? stages.length - 1 : k % 2
        const done = status === 'approved' || status === 'rejected'
        const processingMs = (2 + k * 2) * hour
        const claim: Claim = {
          orgId,
          productId: product.toHexString(),
          productName: name,
          customerId: id(1000 + i * 10 + 3 + (k % 3)).toHexString(),
          revision: 0,
          createdAt,
          amount,
          answers,
          evidence: [],
          status,
          events: [
            {
              at: createdAt,
              actor: 'Demo seeder',
              action: status === 'draft' ? 'draft created' : 'submitted',
            },
          ],
          ...(status !== 'draft' && {
            snapshot: definition,
            version: 1,
            stages,
            stage,
            submittedAt: createdAt,
            deadline: new Date(now + (k * 7 - 5) * hour),
          }),
          ...(done && {
            closedAt: new Date(createdAt.getTime() + processingMs),
            processingMs,
          }),
          ...(status === 'approved' && {
            approvedAmount: Math.round(amount * 0.85),
          }),
        }
        if (done || status === 'information')
          claim.events.push({
            at: claim.closedAt ?? new Date(createdAt.getTime() + hour),
            actor: 'Demo seeder',
            action: status === 'information' ? 'information requested' : status,
            details: {
              note:
                status === 'information'
                  ? 'Please attach an updated proof of loss.'
                  : 'Demo decision.',
            },
          })
        await claims.updateOne(
          { _id: id(3000 + i * 100 + j * 10 + k) },
          { $setOnInsert: claim },
          { upsert: true },
        )
      }
    }
  }
  console.log(
    'Demo data ready: 3 organizations, 22 users, 15 products and 105 claims.',
  )
} finally {
  await client.close()
}
