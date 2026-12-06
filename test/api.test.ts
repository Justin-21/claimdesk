import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn, type ChildProcess } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { MongoClient } from 'mongodb'
import type { Definition } from '../src/domain'

const mongoUrl = process.env.TEST_MONGO_URL
test(
  'tenant isolation, form validation, evidence, workflow decisions and pinned versions through HTTP',
  { skip: !mongoUrl },
  async () => {
    const db = 'claimdesk_test_' + process.pid + '_' + Date.now()
    const port = process.env.TEST_API_PORT ?? '33119'
    const childEnv = {
      ...process.env,
      MONGO_URL: mongoUrl,
      MONGO_DB: db,
      PORT: port,
      DEMO_PASSWORD: 'IntegrationDemo!',
    }
    let server: ChildProcess | undefined
    const mongo = new MongoClient(mongoUrl!)
    async function request<T = Record<string, unknown>>(
      path: string,
      options: { method?: string; token?: string; body?: unknown; status?: number | number[] } = {}
    ) {
      const { method = 'GET', token, body, status = 200 } = options
      const headers: Record<string, string> = {}
      if (token) headers.Authorization = 'Bearer ' + token
      if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
      const response = await fetch('http://127.0.0.1:' + port + '/api' + path, {
        method,
        headers,
        body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      })
      const text = await response.text()
      if (Array.isArray(status)) assert(status.includes(response.status), text)
      else assert.equal(response.status, status, text)
      return text ? (JSON.parse(text) as T) : (undefined as T)
    }
    const login = async (email: string) =>
      (
        await request<{ token: string }>('/login', {
          method: 'POST',
          body: { email, password: 'IntegrationDemo!' },
        })
      ).token
    type Item = {
      _id: string
      revision: number
      version: number
      status: string
      stage: number
      definition: Definition
      draft: Definition
      evidence: { id: string }[]
      events: { action: string }[]
    }
    try {
      const seed = spawn(process.execPath, ['--import', 'tsx', 'src/seed.ts'], {
        env: childEnv,
        stdio: 'inherit',
      })
      await new Promise<void>((resolve, reject) => {
        seed.once('error', reject)
        seed.once('exit', (code) =>
          code === 0 ? resolve() : reject(new Error('Seeder exited with ' + code))
        )
      })
      server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        env: childEnv,
        stdio: 'inherit',
      })
      let ready = false
      for (let attempt = 0; attempt < 60; attempt++) {
        try {
          if ((await fetch('http://127.0.0.1:' + port + '/api/me')).status === 401) {
            ready = true
            break
          }
        } catch {
          await delay(100)
        }
      }
      assert(ready, 'API did not start')
      const [admin, customer, otherTenant, otherCustomer, officer, reviewer, senior, superAdmin] =
        await Promise.all(
          [
            'admin@aster.example',
            'customer@aster.example',
            'officer@juniper.example',
            'customer2@aster.example',
            'officer@aster.example',
            'reviewer@aster.example',
            'reviewer2@aster.example',
            'super@demo.example',
          ].map(login)
        )
      assert.equal((await request<unknown[]>('/organizations', { token: superAdmin })).length, 3)
      const demoProducts = await request<Item[]>('/products', { token: admin })
      assert.equal(demoProducts.length, 5)
      assert.equal(
        new Set(demoProducts.map((product) => JSON.stringify(product.draft.stages))).size,
        5
      )
      await request('/claims', { token: superAdmin, status: 403 })
      await request('/products', {
        method: 'POST',
        token: customer,
        body: { name: 'Forbidden' },
        status: 403,
      })
      const { id: productId } = await request<{ id: string }>('/products', {
        method: 'POST',
        token: admin,
        body: { name: 'Test product' },
        status: 201,
      })
      const definition: Definition = {
        limit: 5000,
        documents: ['Proof'],
        fields: [{ key: 'detail', label: 'Detail v1', type: 'text', required: true }],
        stages: [
          {
            id: 'intake',
            role: 'officer',
            label: 'Intake v1',
            hours: 1,
            requiresVerifiedEvidence: true,
          },
          {
            id: 'review',
            role: 'reviewer',
            label: 'Review v1',
            hours: 1,
            seniorOnly: true,
            when: { field: 'claim_amount', op: 'gt', value: 100 },
          },
        ],
      }
      const product = await request<Item>('/products/' + productId, {
        method: 'PUT',
        token: admin,
        body: { draft: definition, revision: 0 },
      })
      const pub = await request<Item>('/products/' + productId + '/publish', {
        method: 'POST',
        token: admin,
        body: { revision: product.revision },
      })
      const { id } = await request<{ id: string }>('/claims', {
        method: 'POST',
        token: customer,
        body: { productId },
        status: 201,
      })
      const path = '/claims/' + id
      await request(path, { token: otherTenant, status: 404 })
      await request(path, { token: otherCustomer, status: 404 })
      await request('/claims', {
        method: 'POST',
        token: otherTenant,
        body: { productId },
        status: 403,
      })
      await request(path, {
        method: 'PUT',
        token: customer,
        body: { revision: 0, version: 1, amount: 500, answers: {}, submit: true },
        status: 422,
      })
      const evidence = new FormData()
      evidence.set('label', 'Proof')
      evidence.set('revision', '0')
      evidence.set('file', new Blob(['%PDF-1.4\nDemo'], { type: 'application/pdf' }), 'proof.pdf')
      const uploaded = await request<Item>(path + '/evidence', {
        method: 'POST',
        token: customer,
        body: evidence,
        status: 201,
      })
      await request(path + '/evidence/' + uploaded.evidence[0].id, {
        token: otherTenant,
        status: 404,
      })
      const bytes = await fetch(
        'http://127.0.0.1:' + port + '/api' + path + '/evidence/' + uploaded.evidence[0].id,
        { headers: { Authorization: 'Bearer ' + customer } }
      )
      assert.equal(await bytes.text(), '%PDF-1.4\nDemo')
      const submitted = await request<Item>(path, {
        method: 'PUT',
        token: customer,
        body: {
          revision: uploaded.revision,
          version: 1,
          amount: 500,
          answers: { detail: 'Demo' },
          submit: true,
        },
      })
      assert.equal(submitted.status, 'pending')
      const createDraft = async () =>
        '/claims/' +
        (
          await request<{ id: string }>('/claims', {
            method: 'POST',
            token: customer,
            body: { productId },
            status: 201,
          })
        ).id
      const [inReview, staleDraft] = await Promise.all([createDraft(), createDraft()])
      const secondEvidence = await request<Item>(inReview + '/evidence', {
        method: 'POST',
        token: customer,
        body: evidence,
        status: 201,
      })
      const submitV1 = {
        version: 1,
        amount: 500,
        answers: { detail: 'Another claim' },
        submit: true,
      }
      await request(inReview, {
        method: 'PUT',
        token: customer,
        body: { ...submitV1, revision: secondEvidence.revision },
      })
      assert.equal((await request<Item>(staleDraft, { token: customer })).version, 1)
      const versionTwo = structuredClone(definition)
      versionTwo.fields[0].label = 'Detail v2'
      versionTwo.stages[0].label = 'Intake v2'
      const edited = await request<Item>('/products/' + productId, {
        method: 'PUT',
        token: admin,
        body: { draft: versionTwo, revision: pub.revision },
      })
      const [published, old, secondOld] = await Promise.all([
        request<Item>('/products/' + productId + '/publish', {
          method: 'POST',
          token: admin,
          body: { revision: edited.revision },
        }),
        request<Item>(path, { token: officer }),
        request<Item>(inReview, { token: officer }),
      ])
      assert.equal(published.version, 2)
      assert.deepEqual(secondOld.definition, old.definition)
      assert.equal(secondOld.version, 1)
      assert.equal((await request<Item>(inReview, { token: officer })).version, 1)
      const stale = await request<{ message: string }>(staleDraft, {
        method: 'PUT',
        token: customer,
        body: { ...submitV1, revision: 0 },
        status: 409,
      })
      assert.match(stale.message, /published form changed/i)
      const reloaded = await request<Item>(staleDraft, { token: customer })
      assert.equal(reloaded.status, 'draft')
      assert.equal(reloaded.version, 2)
      assert.equal(old.version, 1)
      assert.equal(old.definition.fields[0].label, 'Detail v1')
      assert.equal(old.definition.stages[0].label, 'Intake v1')
      const next = await request<{ id: string }>('/claims', {
        method: 'POST',
        token: customer,
        body: { productId },
        status: 201,
      })
      const draft = await request<Item>('/claims/' + next.id, { token: customer })
      assert.equal(draft.version, 2)
      assert.equal(draft.definition.stages[0].label, 'Intake v2')
      const decision = { method: 'POST', body: { revision: submitted.revision, action: 'approve' } }
      await request(path + '/decision', { ...decision, token: customer, status: 403 })
      await request(path + '/decision', { ...decision, token: reviewer, status: 403 })
      await request(path + '/decision', { ...decision, token: otherTenant, status: 404 })
      await request(path + '/decision', { ...decision, token: officer, status: 422 })
      const verified = await request<Item>(path + '/evidence/' + uploaded.evidence[0].id, {
        method: 'PATCH',
        token: officer,
        body: { revision: submitted.revision, status: 'verified', comment: 'Checked' },
      })
      const advanced = await request<Item>(path + '/decision', {
        ...decision,
        token: officer,
        body: { ...decision.body, revision: verified.revision },
      })
      assert.equal(advanced.stage, 1)
      const ordinaryQueue = await request<Item[]>('/notifications', { token: reviewer })
      const seniorQueue = await request<Item[]>('/notifications', { token: senior })
      assert(!ordinaryQueue.some((item) => item._id === id))
      assert(seniorQueue.some((item) => item._id === id))
      await request(path + '/decision', { ...decision, token: senior, status: 409 })
      await request(path + '/decision', {
        ...decision,
        token: reviewer,
        body: { ...decision.body, revision: advanced.revision },
        status: 403,
      })
      // Keep the ordinary-reviewer denial above, then grant the second reviewer
      // the same capability so both decisions genuinely compete for one revision.
      await mongo
        .db(db)
        .collection('users')
        .updateOne({ email: 'reviewer@aster.example' }, { $set: { seniorReviewer: true } })
      const decisions = await Promise.all(
        [senior, reviewer].map((token) =>
          request<Item | { message: string }>(path + '/decision', {
            method: 'POST',
            token,
            status: [200, 403, 409],
            body: { revision: advanced.revision, action: 'approve', approvedAmount: 450 },
          })
        )
      )
      assert.equal(
        decisions.filter((result) => 'status' in result && result.status === 'approved').length,
        1
      )
      const closed = await request<Item>(path, { token: senior })
      assert.equal(closed.status, 'approved')
      assert.equal(closed.events.filter((event) => event.action === 'approved').length, 1)
    } finally {
      server?.kill()
      await mongo.db(db).dropDatabase()
      await mongo.close()
    }
  }
)
