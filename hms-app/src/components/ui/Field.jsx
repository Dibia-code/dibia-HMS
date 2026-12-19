import { forwardRef, useCallback, useLayoutEffect, useRef } from 'react'
import { cx } from '@/lib/cx'

// Form field wrapper + inputs (.field / .input / .select / .textarea, .form-grid).

export function FormGrid({ children, className }) {
  return <div className={cx('form-grid', className)}>{children}</div>
}

export function Field({ label, hint, error, htmlFor, className, children, span2, required, incomplete }) {
  return (
    <div className={cx('field', error && 'invalid', incomplete && 'incomplete', span2 && 'col-span-2', className)}>
      {label && (
        <label htmlFor={htmlFor}>
          {label}
          {required && <span className="req" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error ? <span className="error">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  )
}

export function Input({ className, ...rest }) {
  return <input className={cx('input', className)} {...rest} />
}

// Grows with its text so long notes never hide inside a scroll box. Pass autoGrow={false} to keep a fixed height.
function fitHeight(el) {
  if (!el) return
  const style = getComputedStyle(el)
  const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight + border}px`
}

export const Textarea = forwardRef(function Textarea({ className, autoGrow = true, onInput, ...rest }, ref) {
  const node = useRef(null)
  const setRef = useCallback((el) => {
    node.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }, [ref])
  useLayoutEffect(() => { if (autoGrow) fitHeight(node.current) }, [autoGrow, rest.value])
  useLayoutEffect(() => {
    if (!autoGrow || typeof ResizeObserver === 'undefined' || !node.current) return
    let width = node.current.clientWidth
    const watch = new ResizeObserver(() => { if (node.current && node.current.clientWidth !== width) { width = node.current.clientWidth; fitHeight(node.current) } })
    watch.observe(node.current)
    return () => watch.disconnect()
  }, [autoGrow])
  return <textarea ref={setRef} className={cx('textarea', autoGrow && 'textarea-grow', className)}
    onInput={(event) => { if (autoGrow) fitHeight(event.currentTarget); onInput?.(event) }} {...rest} />
})

export function Select({ className, children, ...rest }) {
  return (
    <select className={cx('select', className)} {...rest}>
      {children}
    </select>
  )
}
