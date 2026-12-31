import {
  Activity,
  ArrowRight,
  BellRing,
  ClipboardCheck,
  Database,
  Layers,
  LineChart,
  ShieldAlert,
  Sparkles,
  Truck,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { FloatingInventoryBoxes } from '../components/FloatingInventoryBoxes'
import { Reveal } from '../components/Reveal'
import type { PageId } from '../types/inventory'

interface HomePageProps {
  onNavigate: (page: PageId) => void
}

const FEATURES = [
  {
    number: '01',
    title: 'Demand & Stock Forecasting',
    subtitle: 'Forecasting',
    icon: LineChart,
    description:
      'Models historical consumption across critical shop-floor parts—bearings, fasteners, seals, belts, and filters—to project when on-hand stock will dip below safe operating thresholds.',
    tags: ['Depletion curves', 'Usage trends'],
  },
  {
    number: '02',
    title: 'Lead-Time Early Warnings',
    subtitle: 'Early Warnings',
    icon: ShieldAlert,
    description:
      'Compares projected stockout dates against each supplier’s replenishment lead time to flag components before a shortage can stall production lines.',
    tags: ['Risk severity', 'Order deadlines'],
  },
  {
    number: '03',
    title: 'Replenishment Planning',
    subtitle: 'Replenishment',
    icon: ClipboardCheck,
    description:
      'Turns raw low-stock signals into prioritized reorder suggestions with target quantities, estimated batch costs, and clear order-by windows for procurement teams.',
    tags: ['Reorder quantities', 'Supplier alignment'],
  },
]

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: Database,
    title: 'Ingest Stock & Usage Data',
    description:
      'Track SKU quantities, daily consumption rates, safety stock floors, and supplier lead times across plant zones.',
  },
  {
    step: '02',
    icon: Activity,
    title: 'Project Depletion Windows',
    description:
      'Visualize historical movement alongside forward-looking depletion trajectories to see approaching gaps early.',
  },
  {
    step: '03',
    icon: BellRing,
    title: 'Surface Priority Alerts',
    description:
      'Rank components where remaining days of cover narrow toward supplier lead times into Critical and Warning tiers.',
  },
  {
    step: '04',
    icon: Truck,
    title: 'Plan Timely Reorders',
    description:
      'Review recommended replenishment quantities and deadlines in a single table before issuing purchase orders.',
  },
]

export function HomePage({ onNavigate }: HomePageProps) {
  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works')
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="bg-[#101110]">
      {/* Hero Band */}
      <section className="relative overflow-hidden border-b border-[#2A2C2A]">
        {/* Industrial Grid Backdrop */}
        <div
          className="industrial-grid hero-radial-mask pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
        {/* Subtle Warm Golden Ambient Glow */}
        <div
          className="pointer-events-none absolute left-1/2 top-16 h-[340px] w-[620px] -translate-x-1/2 rounded-full bg-[#EBCB45]/[0.06] blur-[110px]"
          aria-hidden="true"
        />
        {/* Subtle floating isometric inventory boxes near hero edges (desktop only) */}
        <FloatingInventoryBoxes />

        <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 pb-24 pt-20 text-center sm:px-6 sm:pb-28 sm:pt-24 lg:px-8 lg:pb-32 lg:pt-28">
          {/* Logo and wordmark in hero (fully transparent, no container box) */}
          <div className="hero-fade-logo mb-8 inline-flex items-center">
            <Logo />
          </div>

          {/* Eyebrow label */}
          <p className="hero-fade-eyebrow inline-flex items-center gap-2 font-mono text-[11.5px] font-medium uppercase tracking-[0.2em] text-[#EBCB45]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EBCB45]" aria-hidden="true" />
            <span>INDUSTRY 4.0 INTELLIGENCE</span>
          </p>

          {/* Main headline with staggered upward clip reveal */}
          <h1 className="hero-display mt-5 font-display font-bold text-[#F2F2ED]">
            <span className="hero-line-clip">
              <span className="hero-line-1 block">Predict shortages.</span>
            </span>
            <span className="hero-line-clip mt-1">
              <span className="hero-line-2 block">
                <span className="hero-accent-phrase inline text-[#EBCB45]">
                  Prevent disruptions.
                </span>
              </span>
            </span>
          </h1>

          {/* Short description */}
          <p className="hero-fade-copy hero-copy mt-6 max-w-2xl text-[#9C9E98]">
            Invero is an AI-powered Inventory Intelligence and Early Warning System built
            for manufacturing teams to monitor component depletion, flag lead-time risks,
            and plan replenishment before lines run dry.
          </p>

          {/* Action buttons */}
          <div className="hero-fade-cta mt-10 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                onNavigate('dashboard')
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              className="btn-accent-glow interactive-btn inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg bg-[#EBCB45] px-6 py-3 text-[14.5px] font-semibold text-[#101110] hover:bg-[#F2D65D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/70"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={scrollToHowItWorks}
              className="interactive-btn inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-lg border border-[#343632] bg-[#161716]/80 px-6 py-3 text-[14.5px] font-medium text-[#F2F2ED] hover:border-[#4A4D47] hover:bg-[#1B1C1B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/50"
            >
              <span>How It Works</span>
            </button>
          </div>

          {/* Quick Demo Navigation Strip (centered section tabs, safe mobile horizontal scroll) */}
          <nav
            aria-label="Invero section tabs"
            className="hero-fade-strip mt-10 w-full overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="mx-auto flex w-max items-center justify-center gap-2">
              {(
                [
                  { id: 'dashboard', label: 'Dashboard' },
                  { id: 'forecast', label: 'AI Forecast' },
                  { id: 'alerts', label: 'Early Warnings' },
                  { id: 'reorders', label: 'Reorder Planner' },
                  { id: 'simulator', label: 'What-if Simulator' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="group interactive-btn relative shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-[#2A2C2A] bg-[#161716]/90 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98] hover:border-[#EBCB45]/50 hover:text-[#EBCB45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/60"
                >
                  <span>{item.label}</span>
                  <span
                    className="pointer-events-none absolute bottom-0 left-1/2 h-[2px] w-7 -translate-x-1/2 origin-center scale-x-0 rounded-full bg-[#EBCB45] transition-transform duration-200 group-hover:scale-x-100 group-focus-visible:scale-x-100"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </nav>

          {/* Subtle context strip */}
          <div className="hero-fade-strip mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-[#242624] pt-6 font-mono text-[11px] uppercase tracking-[0.1em] text-[#6E706A]">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-[#8E908B]" />
              NIT Jamshedpur Hackathon
            </span>
            <span className="hidden h-3 w-px bg-[#2A2C2A] sm:block" aria-hidden="true" />
            <span>Problem Statement 017</span>
            <span className="hidden h-3 w-px bg-[#2A2C2A] sm:block" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#EBCB45]/80" />
              Industry 4.0 Suite
            </span>
          </div>
        </div>
      </section>

      {/* Three Feature Cards Band */}
      <section className="border-b border-[#2A2C2A] bg-[#101110]">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <Reveal className="mb-10 max-w-2xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#EBCB45]">
              Core Capabilities
            </p>
            <h2 className="section-display mt-2.5 font-display font-bold text-[#F2F2ED]">
              Clarity from shop floor to purchase order.
            </h2>
          </Reveal>

          <div className="grid overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] md:grid-cols-3">
            {FEATURES.map((feature, index) => {
              const Icon = feature.icon
              return (
                <Reveal
                  key={feature.number}
                  delayMs={index * 90}
                  className={`flex ${
                    index > 0
                      ? 'border-t border-[#2A2C2A] md:border-l md:border-t-0'
                      : ''
                  }`}
                >
                  <article className="group relative flex w-full flex-col justify-between p-7 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#202220] sm:p-8">
                  {/* Top gold accent bar on hover */}
                  <span
                    className="absolute inset-x-0 top-0 h-[2px] bg-transparent transition-colors duration-200 group-hover:bg-[#EBCB45]"
                    aria-hidden="true"
                  />

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-display text-3xl font-bold tracking-tight text-[#3A3D38] transition-colors duration-200 group-hover:text-[#EBCB45]">
                        {feature.number}
                      </span>
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2E302E] bg-[#141514] text-[#9C9E98] transition-colors duration-200 group-hover:border-[#EBCB45]/40 group-hover:text-[#EBCB45]">
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </div>
                    </div>

                    <p className="mt-7 font-mono text-[11px] uppercase tracking-[0.12em] text-[#8E908B]">
                      {feature.subtitle}
                    </p>
                    <h3 className="mt-1.5 font-display text-xl font-bold tracking-[-0.015em] text-[#F2F2ED] transition-colors duration-200 group-hover:text-[#EBCB45]">
                      {feature.title}
                    </h3>
                    <p className="mt-3 text-[14px] leading-[1.65] text-[#9C9E98]">
                      {feature.description}
                    </p>
                  </div>

                  <div className="mt-7 flex flex-wrap gap-2">
                    {feature.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[#2E302E] bg-[#141514] px-2.5 py-1 font-mono text-[11px] text-[#8E908B]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  </article>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* How It Works Band */}
      <section
        id="how-it-works"
        className="scroll-mt-16 border-b border-[#2A2C2A] bg-[#121312]"
      >
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#EBCB45]">
                How It Works
              </p>
              <h2 className="section-display mt-2.5 font-display font-bold text-[#F2F2ED]">
                Four steps to proactive inventory control.
              </h2>
            </div>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-[#8E908B]">
              Explore the full Stage 1–8 prototype covering forecasting, lead-time-aware
              alerts, MOQ-aware reorder drafts, and read-only What-if disruption simulations.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item, idx) => {
              const Icon = item.icon
              return (
                <Reveal key={item.step} delayMs={idx * 75} className="flex">
                  <div className="group relative flex w-full flex-col rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3A3D38]">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[#EBCB45]">
                        STEP {item.step}
                      </span>
                      <Icon className="h-4.5 w-4.5 text-[#6E706A] transition-colors group-hover:text-[#F2F2ED]" />
                    </div>
                    <h3 className="mt-5 font-display text-[17px] font-bold text-[#F2F2ED]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[13.5px] leading-[1.6] text-[#9C9E98]">
                      {item.description}
                    </p>
                  </div>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* Closing CTA Band with diagonal hatch */}
      <section className="diagonal-hatch bg-[#101110]">
        <Reveal className="mx-auto flex max-w-4xl flex-col items-center px-4 py-20 text-center sm:px-6 lg:py-24">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#8E908B]">
            Ready to explore
          </p>
          <h2 className="cta-display mt-3 font-display font-bold text-[#F2F2ED]">
            Inspect live database stock signals in the Dashboard.
          </h2>
          <p className="mt-3 max-w-xl text-[15px] text-[#9C9E98]">
            Review critical bearings, bolts, seals, belts, and filters—complete with
            interactive depletion charts, supplier lead times, and reorder plans.
          </p>
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="btn-accent-glow interactive-btn mt-8 inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg bg-[#EBCB45] px-6 py-3 text-[14.5px] font-semibold text-[#101110] hover:bg-[#F2D65D]"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </Reveal>
      </section>
    </div>
  )
}
