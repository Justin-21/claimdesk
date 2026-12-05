import { loadEnvFile } from 'node:process'

try {
  loadEnvFile()
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
}

export const config = {
  mongoUrl: process.env.MONGO_URL || 'mongodb://127.0.0.1:27017',
  mongoDb: process.env.MONGO_DB || 'claimdesk',
  port: Number(process.env.PORT || 3001),
}
