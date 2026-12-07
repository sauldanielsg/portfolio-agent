export function ContactMenu() {
  return (
    <div className="contact-menu">
      <button popoverTarget="contact-links">Contact Saul</button>
      <nav id="contact-links" popover="auto" aria-label="Contact Saul">
        <a href="mailto:sauldanielsg@gmail.com">Email (preferred) <span>sauldanielsg@gmail.com</span></a>
        <a href="https://www.linkedin.com/in/saul-silva-g/">LinkedIn <span>Saul Silva ↗</span></a>
        <a href="tel:+14424327340">Phone <span>+1 442 432 7340</span></a>
      </nav>
    </div>
  )
}
