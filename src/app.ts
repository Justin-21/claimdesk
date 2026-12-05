import express from 'express'
import { allow, authenticate } from './auth'
import { errorHandler } from './http'
import { claimRoutes } from './routes/claims'
import { evidenceRoutes } from './routes/evidence'
import { productRoutes } from './routes/products'
import { reportRoutes } from './routes/reports'
import { sessionRoutes } from './routes/session'

export const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '256kb' }))
app.use('/api', (_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  next()
})

app.use('/api', sessionRoutes)
app.use(
  '/api',
  authenticate,
  allow('admin', 'officer', 'reviewer', 'customer'),
  productRoutes,
  reportRoutes,
  claimRoutes,
  evidenceRoutes
)
app.use(errorHandler)
