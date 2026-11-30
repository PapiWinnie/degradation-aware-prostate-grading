import { CONDITIONS } from '../constants'

// The line above a result naming what produced it. The condition is passed as
// its id and shown by name.
export default function RunHeader({ model, customWeights, conditionId }) {
  const conditionName = CONDITIONS.find((c) => c.id === conditionId)?.name
  return (
    <p className='font-mono text-xs text-[#6B6577]'>
      {model}{customWeights ? ' (custom weights)' : ''} · {conditionName}
    </p>
  )
}
