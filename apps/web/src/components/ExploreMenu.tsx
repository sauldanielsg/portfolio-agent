type Props = {
  onOpenCV: () => void;
  onOpenAbout: () => void;
  onOpenMeeting: () => void;
};

export function ExploreMenu({ onOpenCV, onOpenAbout, onOpenMeeting }: Props) {
  return (
    <div>
      <button popoverTarget="explore-links">Explore</button>
      <nav id="explore-links" className="header-popover" popover="auto" aria-label="Explore Saul">
        <button popoverTarget="explore-links" popoverTargetAction="hide" onClick={onOpenCV}>Full CV</button>
        <button popoverTarget="explore-links" popoverTargetAction="hide" onClick={onOpenAbout}>About me</button>
        <button popoverTarget="explore-links" popoverTargetAction="hide" onClick={onOpenMeeting}>Request a meeting</button>
      </nav>
    </div>
  );
}
