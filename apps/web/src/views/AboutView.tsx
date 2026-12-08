import portrait from '../assets/saul-and-dog.webp';

export function AboutView() {
  return (
    <article className="portfolio-page about-page">
      <h1>About me</h1>
      <img className="about-photo" src={portrait} alt="Saul holding his dog outdoors" width={720} height={960} />
      <div className="portfolio-copy">
        <p>I’m Saul, a full-stack software engineer. I enjoy building tools that people can use every day, from reusable React components to backend services and data pipelines.</p>
        <p>I like working across those layers because they inform each other. Building this portfolio gave me a chance to bring them together and learn how to make an AI assistant answer from my résumé.</p>
      </div>
    </article>
  );
}
