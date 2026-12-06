import { createAgent, registerTools } from '@ui-sdk/web/agent'

// Initialize the page agent before any @ui-sdk/web custom elements define or
// upgrade, so ui-sdk observe hooks every component as it mounts.
export const agent = createAgent({
  allow: (step) => !step.confirm,
})

if (typeof window !== 'undefined') {
  ;(window as unknown as { agent: typeof agent }).agent = agent
  registerTools(agent, {
    allow: (step) => !step.confirm,
  })
}
