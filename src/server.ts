import { app } from './app'
import { config } from './config'
import { escalate } from './services/workflow'
import { client, indexes } from './store'

await client.connect()
await indexes()

const escalation = setInterval(() => void escalate().catch((error) => console.error(error)), 30_000)
escalation.unref()

app.listen(config.port, '0.0.0.0', () =>
  console.log('Claimdesk API listening on port ' + config.port)
)
