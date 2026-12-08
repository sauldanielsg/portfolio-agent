const bookingUrl = import.meta.env.VITE_MEETING_URL?.trim();

export function MeetingView() {
  return (
    <article className="portfolio-page">
      <h1>Request a meeting</h1>
      <div className="portfolio-copy">
        <p>{bookingUrl
          ? 'Share what you’d like to discuss and pick a time. I’ll review your request before confirming.'
          : 'Email me with what you’d like to discuss and a few times that work for you.'}</p>
        {bookingUrl && (
          <a className="portfolio-button primary-outline" href={bookingUrl} target="_blank" rel="noopener noreferrer">
            View available times ↗
          </a>
        )}
        <a className="portfolio-button" href="mailto:sauldanielsg@gmail.com?subject=Meeting%20request">Email Saul</a>
      </div>
    </article>
  );
}
