import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Brain,
  MessageSquare,
  Dumbbell,
  BookOpen,
  Bell,
  Layout,
  Lock,
  Sparkles,
  ArrowRight,
  ChevronDown,
} from 'lucide-react'

function useInView(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [threshold])
  return { ref, visible }
}

const features = [
  {
    icon: Brain,
    title: 'Lifelong Memory',
    desc: 'Profile facts, episodic recall, and semantic search. Your AI actually knows you.',
    accent: 'from-amber-400 to-orange-500',
    glow: 'bg-amber-500/20',
  },
  {
    icon: MessageSquare,
    title: 'Streaming Chat',
    desc: 'Real-time responses with tool calling and persistent history across sessions.',
    accent: 'from-cyan-400 to-blue-500',
    glow: 'bg-cyan-500/20',
  },
  {
    icon: Dumbbell,
    title: 'Skill Plugins',
    desc: 'Fitness, habits, notes, learning — modular skills that extend what your AI can do.',
    accent: 'from-rose-400 to-pink-500',
    glow: 'bg-rose-500/20',
  },
  {
    icon: Layout,
    title: 'Dynamic Interface',
    desc: 'Schema-driven dashboards, charts, and data views that adapt to your workflow.',
    accent: 'from-violet-400 to-purple-500',
    glow: 'bg-violet-500/20',
  },
  {
    icon: Bell,
    title: 'Proactive Agent',
    desc: 'Reminders, scheduled check-ins, and intelligent follow-ups when it matters.',
    accent: 'from-emerald-400 to-teal-500',
    glow: 'bg-emerald-500/20',
  },
  {
    icon: Lock,
    title: 'Privacy First',
    desc: 'Self-hostable. Local PostgreSQL. No third-party data sharing. Your data stays yours.',
    accent: 'from-zinc-300 to-zinc-400',
    glow: 'bg-zinc-400/20',
  },
]

export default function Homepage() {
  const navigate = useNavigate()
  const tagline = useInView(0.15)
  const featuresSection = useInView(0.08)
  const howItWorks = useInView(0.1)
  const cta = useInView(0.15)
  const [heroLoaded, setHeroLoaded] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setHeroLoaded(true), 100)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="homepage-root min-h-screen bg-zinc-950 text-zinc-100 overflow-x-hidden">

      {/* ─── HERO ─── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-6">
        {/* Background effects */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {/* Main warm glow */}
          <div className="absolute top-[30%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1000px] h-[600px] rounded-full bg-daemon-500/[0.06] blur-[180px] homepage-glow-pulse" />
          {/* Secondary cool accent */}
          <div className="absolute bottom-[20%] left-[20%] w-[400px] h-[400px] rounded-full bg-violet-600/[0.03] blur-[120px]" />
          <div className="absolute top-[20%] right-[15%] w-[300px] h-[300px] rounded-full bg-cyan-600/[0.03] blur-[100px]" />
          {/* Grid pattern */}
          <div className="absolute inset-0 opacity-[0.03]" style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '60px 60px',
          }} />
        </div>

        {/* Hero content */}
        <div
          className="relative z-10 flex flex-col items-center"
          style={{
            opacity: heroLoaded ? 1 : 0,
            transform: heroLoaded ? 'translateY(0)' : 'translateY(32px)',
            transition: 'opacity 1s cubic-bezier(0.22,1,0.36,1), transform 1s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          {/* Logo */}
          <div className="relative mb-10">
            <div className="h-24 w-24 rounded-[28px] bg-gradient-to-br from-daemon-400 via-daemon-500 to-daemon-700 flex items-center justify-center shadow-2xl shadow-daemon-500/30 ring-1 ring-white/10">
              <Sparkles className="h-12 w-12 text-white" />
            </div>
            <div className="absolute inset-0 rounded-[28px] bg-daemon-500/30 blur-3xl scale-[2] -z-10 homepage-glow-pulse" />
          </div>

          {/* Title */}
          <h1 className="homepage-display text-[clamp(4rem,10vw,8rem)] font-bold tracking-[0.15em] uppercase leading-none">
            <span className="bg-gradient-to-b from-white via-zinc-200 to-zinc-500 bg-clip-text text-transparent">
              Daemon
            </span>
          </h1>

          <p
            className="mt-6 text-base md:text-lg tracking-[0.3em] uppercase text-zinc-400 homepage-display font-medium"
            style={{
              opacity: heroLoaded ? 1 : 0,
              transition: 'opacity 1.2s ease 0.5s',
            }}
          >
            Personal AI Operating System
          </p>

          {/* Hero CTA */}
          <div
            className="mt-12 flex items-center gap-4"
            style={{
              opacity: heroLoaded ? 1 : 0,
              transition: 'opacity 1.2s ease 0.8s',
            }}
          >
            <button
              onClick={() => navigate('/login')}
              className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-white text-zinc-950 font-semibold text-sm tracking-wide hover:bg-zinc-100 transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] shadow-lg shadow-white/10 homepage-display"
            >
              Get Started Free
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform duration-300" />
            </button>
            <a
              href="#features"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-zinc-700 text-zinc-300 text-sm font-medium tracking-wide hover:border-zinc-500 hover:text-white transition-all duration-300 homepage-display"
            >
              Learn more
            </a>
          </div>
        </div>

        {/* Scroll hint */}
        <div
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
          style={{
            opacity: heroLoaded ? 0.5 : 0,
            transition: 'opacity 1.5s ease 1.5s',
          }}
        >
          <ChevronDown className="h-5 w-5 text-zinc-500 animate-bounce" style={{ animationDuration: '2.5s' }} />
        </div>
      </section>

      {/* ─── TAGLINE (deliberately far from logo) ─── */}
      <section className="relative py-36 md:py-48 px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[500px] bg-daemon-500/[0.05] rounded-full blur-[160px]" />
        </div>

        <div
          ref={tagline.ref}
          className="relative z-10 max-w-5xl mx-auto text-center"
          style={{
            opacity: tagline.visible ? 1 : 0,
            transform: tagline.visible ? 'translateY(0)' : 'translateY(50px)',
            transition: 'opacity 1.1s cubic-bezier(0.22,1,0.36,1), transform 1.1s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <p className="homepage-serif text-[clamp(2.5rem,6vw,5.5rem)] leading-[1.1] text-white font-semibold">
            An AI that{' '}
            <span className="italic bg-gradient-to-r from-daemon-300 via-daemon-400 to-amber-300 bg-clip-text text-transparent">
              doesn&rsquo;t forget
            </span>
          </p>
          <p className="mt-10 text-xl md:text-2xl text-zinc-400 max-w-2xl mx-auto leading-relaxed font-light homepage-display">
            Most AI starts every conversation from zero. Daemon remembers who you are,
            what you care about, and what you&rsquo;re working toward.
          </p>
        </div>
      </section>

      {/* ─── FEATURES ─── */}
      <section id="features" className="relative py-32 md:py-40 px-6">
        <div
          ref={featuresSection.ref}
          className="max-w-6xl mx-auto"
          style={{
            opacity: featuresSection.visible ? 1 : 0,
            transition: 'opacity 0.8s ease',
          }}
        >
          <div className="text-center mb-20">
            <span className="inline-block px-4 py-1.5 rounded-full border border-daemon-500/30 bg-daemon-500/10 text-daemon-400 text-xs font-semibold tracking-[0.2em] uppercase homepage-display mb-5">
              Capabilities
            </span>
            <h2 className="homepage-display text-4xl md:text-5xl font-bold text-white tracking-tight">
              Everything you need
            </h2>
            <p className="mt-4 text-lg text-zinc-500 homepage-display">
              Nothing you don&rsquo;t.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f, i) => (
              <div
                key={f.title}
                className="group relative rounded-2xl border border-zinc-800/60 bg-zinc-900/40 p-7 hover:border-zinc-700/80 hover:bg-zinc-900/70 transition-all duration-500"
                style={{
                  opacity: featuresSection.visible ? 1 : 0,
                  transform: featuresSection.visible ? 'translateY(0)' : 'translateY(24px)',
                  transition: `opacity 0.6s ease ${i * 0.08}s, transform 0.6s ease ${i * 0.08}s, border-color 0.5s, background-color 0.5s`,
                }}
              >
                {/* Hover glow */}
                <div className={`absolute -inset-px rounded-2xl ${f.glow} blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-700 -z-10`} />

                <div className={`inline-flex h-12 w-12 rounded-xl bg-gradient-to-br ${f.accent} items-center justify-center mb-5 shadow-lg`}>
                  <f.icon className="h-6 w-6 text-white" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-2 homepage-display">
                  {f.title}
                </h3>
                <p className="text-[15px] text-zinc-400 leading-relaxed">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── HOW IT WORKS ─── */}
      <section className="relative py-32 md:py-40 px-6 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-zinc-700/50 to-transparent" />
          <div className="absolute bottom-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-zinc-700/50 to-transparent" />
        </div>

        <div
          ref={howItWorks.ref}
          className="max-w-5xl mx-auto relative z-10"
          style={{
            opacity: howItWorks.visible ? 1 : 0,
            transition: 'opacity 0.8s ease',
          }}
        >
          <div className="text-center mb-20">
            <span className="inline-block px-4 py-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-xs font-semibold tracking-[0.2em] uppercase homepage-display mb-5">
              How it works
            </span>
            <h2 className="homepage-display text-4xl md:text-5xl font-bold text-white tracking-tight">
              Memory that compounds
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { step: '01', label: 'Converse', detail: 'Talk naturally. Every interaction is understood in full context.', color: 'text-daemon-400 border-daemon-500/30' },
              { step: '02', label: 'Remember', detail: 'Facts, preferences, and episodes are extracted and stored automatically.', color: 'text-cyan-400 border-cyan-500/30' },
              { step: '03', label: 'Recall', detail: 'Semantic search surfaces the right memories exactly when needed.', color: 'text-violet-400 border-violet-500/30' },
              { step: '04', label: 'Act', detail: 'Skills execute with full context — plans, reminders, notes, and more.', color: 'text-emerald-400 border-emerald-500/30' },
            ].map((s, i) => (
              <div
                key={s.step}
                className="relative text-left p-6 rounded-2xl border border-zinc-800/50 bg-zinc-900/30 hover:bg-zinc-900/60 transition-all duration-500"
                style={{
                  opacity: howItWorks.visible ? 1 : 0,
                  transform: howItWorks.visible ? 'translateY(0)' : 'translateY(20px)',
                  transition: `opacity 0.5s ease ${i * 0.12}s, transform 0.5s ease ${i * 0.12}s, background-color 0.5s`,
                }}
              >
                <span className={`inline-block text-[13px] font-mono font-bold ${s.color.split(' ')[0]} mb-3`}>{s.step}</span>
                <h3 className="text-xl font-bold text-white mb-2 homepage-display">{s.label}</h3>
                <p className="text-[15px] text-zinc-400 leading-relaxed">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA ─── */}
      <section className="relative py-40 md:py-52 px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-daemon-500/[0.06] rounded-full blur-[200px] homepage-glow-pulse" />
        </div>

        <div
          ref={cta.ref}
          className="relative z-10 max-w-3xl mx-auto text-center"
          style={{
            opacity: cta.visible ? 1 : 0,
            transform: cta.visible ? 'translateY(0)' : 'translateY(30px)',
            transition: 'opacity 0.9s ease, transform 0.9s ease',
          }}
        >
          <h2 className="homepage-serif text-[clamp(2rem,5vw,4rem)] font-bold text-white leading-tight mb-5">
            Start building your{' '}
            <span className="italic bg-gradient-to-r from-daemon-300 via-amber-300 to-daemon-400 bg-clip-text text-transparent">
              second brain
            </span>
          </h2>
          <p className="text-xl text-zinc-400 mb-12 homepage-display">
            Free to start. Your data stays on your machine.
          </p>

          <button
            onClick={() => navigate('/login')}
            className="group inline-flex items-center gap-3 px-10 py-5 rounded-full bg-gradient-to-r from-daemon-500 to-daemon-600 text-white font-semibold text-lg tracking-wide shadow-2xl shadow-daemon-500/25 hover:shadow-daemon-500/40 hover:from-daemon-400 hover:to-daemon-500 transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] homepage-display"
          >
            Get Started
            <ArrowRight className="h-5 w-5 group-hover:translate-x-1 transition-transform duration-300" />
          </button>
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="border-t border-zinc-800/50 py-12 px-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-daemon-500 to-daemon-700 flex items-center justify-center shadow-md shadow-daemon-900/30">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm tracking-[0.15em] uppercase text-zinc-400 font-semibold homepage-display">Daemon</span>
          </div>
          <p className="text-sm text-zinc-600">
            &copy; {new Date().getFullYear()} Daemon
          </p>
        </div>
      </footer>
    </div>
  )
}
