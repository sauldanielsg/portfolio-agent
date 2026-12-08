import './Recharging.css';

type Props = {
  name: string;
  headline: string;
  message: string;
  onOpenCV?: () => void;
  onBack: () => void;
};

export function RechargingView({ name, headline, message, onOpenCV, onBack }: Props) {
  return (
    <section className="recharging" aria-labelledby="recharge-heading">
      <div className="recharge-content">
        <div className="sleepy-mascot" aria-hidden="true">
          <div className="mascot-screen">
            <i className="eye left" /><i className="eye right" /><i className="mouth" />
          </div>
        </div>
        <h1 id="recharge-heading" tabIndex={-1} autoFocus>Recharging…</h1>
        <div className="battery" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
        <p role="status">{message}</p>
        {onOpenCV && <p>You can still explore {name.split(' ')[0]}’s full CV.</p>}
        <div className="recharge-actions">
          {onOpenCV && <button className="open-cv" onClick={onOpenCV}>Open full CV</button>}
          <button onClick={onBack}>Back to chat</button>
        </div>
      </div>
      <footer className="byline">{name} · {headline}</footer>
    </section>
  );
}
