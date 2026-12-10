import portrait from '../assets/saul-and-dog.webp';
import toptalWordmark from '../assets/toptal-wordmark.svg';

export function AboutView() {
  return (
    <article className="portfolio-page about-page">
      <h1>About me</h1>
      <img className="about-photo" src={portrait} alt="Saul holding his dog outdoors" width={720} height={960} />
      <div className="portfolio-copy">
        <p>I’m Saul, a full-stack software engineer. I enjoy building tools that people can use every day, from reusable React components to backend services and data pipelines.</p>
        <p>I like working across those layers because they inform each other. Building this portfolio gave me a chance to bring them together and learn how to make an AI assistant answer from my résumé.</p>
        <p>I was born and raised in Mexico, earned a B.S. in Computer Engineering from the Autonomous University of Baja California in 2018, and moved to San Diego in 2021. I speak Spanish and English.</p>
        <p>Outside of work, I like lifting weights, spending time with my Pomeranian, and watching scary movies.</p>
        <a
          className="portfolio-button toptal-badge"
          href="https://www.toptal.com/developers/resume/saul-silva#vZGdEE"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src={toptalWordmark} alt="Toptal" width={60} height={17} />
          <span>Top 3% Talent</span>
        </a>
      </div>
    </article>
  );
}
