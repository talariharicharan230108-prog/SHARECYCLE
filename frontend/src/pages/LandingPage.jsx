import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ShieldCheck,
  Repeat,
  Users,
  BookOpen,
  Cpu,
  Calculator,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="space-y-20">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900 px-6 py-16 text-white shadow-xl sm:px-12 sm:py-24">
        <div className="relative z-10 max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-brand-100">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Campus Peer-to-Peer Resource Sharing • 100% Free Borrowing
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Why Buy When You Can <span className="text-brand-200">Borrow?</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-200">
            ShareCycle connects students who own scientific calculators, textbooks, lab kits,
            electronics, and accessories with classmates who temporarily need them—backed by
            verified institutions, controlled return workflows, and transparent trust scores.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-900 shadow transition hover:bg-brand-50"
            >
              {isAuthenticated ? 'Go to Dashboard' : 'Create Student Account'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/items"
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              Browse Available Resources
            </Link>
          </div>
        </div>
      </section>

      {/* Problem & Solution */}
      <section className="grid gap-8 md:grid-cols-2">
        <div className="card p-8">
          <h2 className="text-xl font-bold text-slate-900">The Campus Problem</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Every semester, students spend heavily on scientific calculators, reference textbooks,
            Arduino kits, tripods, and drafting tools that are only used for a few exams or mini-projects.
            Meanwhile, identical resources sit idle in hostel rooms and backpacks across the same campus.
          </p>
        </div>
        <div className="card border-brand-200 bg-brand-50/50 p-8">
          <h2 className="text-xl font-bold text-brand-900">How ShareCycle Solves It</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            Instead of buying and selling, ShareCycle enables secure, free peer-to-peer borrowing.
            Every item moves through a verified lifecycle—request, atomic reservation, handover,
            return confirmation, and mutual review—so lending stays safe and accountable.
          </p>
        </div>
      </section>

      {/* Popular Categories */}
      <section>
        <h2 className="text-center text-2xl font-bold text-slate-900">Resources Students Share Every Day</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Calculator, title: 'Academic Equipment', desc: 'Scientific calculators, calipers & lab drafting kits' },
            { icon: BookOpen, title: 'Textbooks', desc: 'AIML, CSE, ECE & competitive exam references' },
            { icon: Cpu, title: 'Electronics', desc: 'Arduino, Raspberry Pi, sensors & jumper kits' },
            { icon: Users, title: 'Sports & Accessories', desc: 'Tripods, badminton rackets, cables & event gear' },
          ].map(({ icon: Icon, title, desc }) => (
            <Link
              key={title}
              to={`/items?category=${encodeURIComponent(title === 'Textbooks' ? 'Books' : title === 'Sports & Accessories' ? 'Sports Equipment' : title)}`}
              className="card p-6 transition hover:-translate-y-0.5 hover:border-brand-300"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust & Security Highlights */}
      <section className="grid gap-6 md:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: 'Institutional Verification',
            desc: 'Backed by a relational SQLite registry linking institutions, departments, and verified student records.',
          },
          {
            icon: Repeat,
            title: 'Safe Atomic Booking',
            desc: 'Prevents overlapping approved reservations using MongoDB transactions or atomic per-item locks.',
          },
          {
            icon: Clock,
            title: 'Automated Overdue Tracking',
            desc: 'Background jobs flag overdue items, notify participants, and recalculate server-computed trust scores.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="card p-6">
            <Icon className="h-6 w-6 text-brand-600" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
