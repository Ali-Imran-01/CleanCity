import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import HeroIllustration from '../components/HeroIllustration';
import { getStats } from '../services/complaintService';

const STEPS = [
  { number: '01', icon: '♙', title: 'Create your account', text: 'Register with your name and email address to submit and manage your complaints.' },
  { number: '02', icon: '✎', title: 'Report the issue', text: 'Select the problem type, add a photo, pin the location on the map and describe what needs attention.' },
  { number: '03', icon: '⌕', title: 'Track the progress', text: 'Use your tracking ID to see whether the issue is submitted, assigned, in progress or resolved.' }
];

export default function HomePage() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    getStats().then((data) => { if (active) setStats(data.stats); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const value = (key) => (stats ? stats[key] : '—');

  return (
    <>
      <section className="hero container">
        <div className="hero__content">
          <p className="eyebrow"><span className="eyebrow__dot" /> COMMUNITY CLEANLINESS PORTAL</p>
          <h1>A cleaner city<br />starts with <span>one report.</span></h1>
          <p className="hero__description">
            See a sanitation issue in your neighbourhood? Report it to the right team, receive a tracking ID,
            and follow its progress from submission to resolution.
          </p>
          <div className="hero__actions">
            <Link className="button button--primary" to="/report">Report a Complaint <span aria-hidden="true">→</span></Link>
            <Link className="button button--soft" to="/track">Track a Complaint</Link>
          </div>
          <p className="hero__note"><span className="hero__check">✓</span> Your report helps make public spaces cleaner for everyone.</p>
        </div>
        <HeroIllustration />
      </section>

      <section className="stats container" aria-label="Community statistics">
        <article className="stat-card"><div className="stat-card__icon">▤</div><div><strong>{value('total')}</strong><span>Total complaints</span></div></article>
        <article className="stat-card"><div className="stat-card__icon stat-card__icon--blue">◷</div><div><strong>{value('inProgress')}</strong><span>In progress</span></div></article>
        <article className="stat-card"><div className="stat-card__icon stat-card__icon--gold">✓</div><div><strong>{value('resolved')}</strong><span>Resolved issues</span></div></article>
      </section>

      <section className="section section--tint">
        <div className="container">
          <div className="section-heading">
            <p className="eyebrow">THREE SIMPLE STEPS</p>
            <h2>How CleanCity works</h2>
            <p>A clear process helps your report reach the right people.</p>
          </div>
          <div className="steps-grid">
            {STEPS.map((step) => (
              <article className="step-card" key={step.number}>
                <span className="step-card__number">{step.number}</span>
                <div className="step-card__icon">{step.icon}</div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cta container">
        <div>
          <p className="eyebrow">SMALL ACTION, BIG DIFFERENCE</p>
          <h2>Let's make our neighbourhoods cleaner.</h2>
          <p>Every useful report is a step towards a cleaner community.</p>
        </div>
        <Link className="button button--primary" to="/report">Report an Issue →</Link>
      </section>
    </>
  );
}
