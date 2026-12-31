import { useEffect, useRef, useState, type ReactNode } from 'react'

interface RevealProps {
  children: ReactNode
  className?: string
  delayMs?: number
  yOffset?: number
}

function shouldSkipMotion(): boolean {
  if (typeof window === 'undefined') return true
  if (typeof IntersectionObserver === 'undefined') return true
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * Lightweight IntersectionObserver-driven reveal that fires once per section.
 * Animates only GPU-friendly transform + opacity and stays visible if motion is reduced.
 */
export function Reveal({
  children,
  className = '',
  delayMs = 0,
  yOffset = 18,
}: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState<boolean>(() => shouldSkipMotion())

  useEffect(() => {
    if (visible) return
    const node = ref.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true)
            observer.unobserve(entry.target)
          }
        }
      },
      {
        threshold: 0.08,
        rootMargin: '0px 0px -24px 0px',
      },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  return (
    <div
      ref={ref}
      className={`scroll-reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{
        transitionDelay: visible && delayMs > 0 ? `${delayMs}ms` : '0ms',
        ['--reveal-y' as string]: `${yOffset}px`,
      }}
    >
      {children}
    </div>
  )
}
