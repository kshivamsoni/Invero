import { Logo } from './Logo'
import type { PageId } from '../types/inventory'

interface FooterProps {
  onNavigate: (page: PageId) => void
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-[#2A2C2A] bg-[#101110]">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Logo compact />
          <span className="hidden h-4 w-px bg-[#2A2C2A] sm:block" aria-hidden="true" />
          <p className="text-[13px] text-[#8E908B]">
            NIT Jamshedpur Industry 4.0 Hackathon · Problem Statement 017
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#8E908B]">
          <button
            type="button"
            onClick={() => {
              onNavigate('home')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="cursor-pointer transition hover:text-[#F2F2ED]"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="cursor-pointer transition hover:text-[#F2F2ED]"
          >
            Dashboard
          </button>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6E706A]">
            Industry 4.0 Suite
          </span>
        </div>
      </div>
    </footer>
  )
}
