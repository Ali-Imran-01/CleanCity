/** Decorative city scene drawn entirely with CSS (see home.css). */
export default function HeroIllustration() {
  return (
    <div className="hero-visual" role="img" aria-label="Illustration of a clean city with trees and buildings">
      <div className="hero-visual__sun" />
      <div className="hero-visual__cloud hero-visual__cloud--one" />
      <div className="hero-visual__cloud hero-visual__cloud--two" />
      <div className="hero-visual__building hero-visual__building--a"><i /><i /><i /><i /></div>
      <div className="hero-visual__building hero-visual__building--b"><i /><i /><i /><i /><i /><i /></div>
      <div className="hero-visual__building hero-visual__building--c"><i /><i /><i /><i /></div>
      <div className="hero-visual__tree hero-visual__tree--a"><b /></div>
      <div className="hero-visual__tree hero-visual__tree--b"><b /></div>
      <div className="hero-visual__ground" />
      <div className="hero-visual__label">
        <span className="hero-visual__label-icon">✓</span>
        <span><strong>Cleaner streets</strong><small>Healthier communities</small></span>
      </div>
    </div>
  );
}
