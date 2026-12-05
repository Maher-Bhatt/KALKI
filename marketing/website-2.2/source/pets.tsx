/** One pet, one pose, paused, on a transparent page: ?s=<species>&pose=<pose>&size=<px>. */
import { createRoot } from 'react-dom/client'
import { Bolt } from '../../../desktop/src/renderer/src/pet/Bolt'

const q = new URLSearchParams(location.search)
const size = Number(q.get('size') || 360)
createRoot(document.getElementById('pet')!).render(
  <div id="frame" style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}>
    <Bolt species={q.get('s') || 'bolt'} pose={(q.get('pose') || 'idle') as never} size={size * 0.86} paused />
  </div>,
)
