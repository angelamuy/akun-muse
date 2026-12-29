import { useEffect } from 'react'
import { useAppStore } from '../store/useAppStore'

export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const st = useAppStore.getState()
      const target = e.target as HTMLElement | null
      const inEditable =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)

      const key = e.key.toLowerCase()
      if (!e.shiftKey && key === 'n') {
        e.preventDefault()
        st.setModal({ type: 'profile', mode: 'create' })
        return
      }
      if (st.modal !== null || inEditable) return

      if (!e.shiftKey && key === '1') {
        e.preventDefault()
        void st.navigate('workflow')
      } else if (!e.shiftKey && key === '2') {
        e.preventDefault()
        void st.navigate('muse')
      } else if (!e.shiftKey && key === '3') {
        e.preventDefault()
        void st.navigate('packages')
      } else if (!e.shiftKey && key === '4') {
        e.preventDefault()
        void st.navigate('accounts')
      } else if (!e.shiftKey && key === 'pageup') {
        e.preventDefault()
        st.cycleProfile(-1)
      } else if (!e.shiftKey && key === 'pagedown') {
        e.preventDefault()
        st.cycleProfile(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
