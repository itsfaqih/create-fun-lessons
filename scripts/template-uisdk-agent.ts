import { createAgent, registerTools } from '@ui-sdk/web/agent'

// Run createAgent() before any @ui-sdk/web element modules register so observe
// hears every component instance as it connects.
export const agent = createAgent({
  allow: (step) => !step.confirm,
})

if (typeof window !== 'undefined') {
  ;(window as unknown as { agent: typeof agent }).agent = agent
  registerTools(agent, {
    allow: (step) => !step.confirm,
  })
}
