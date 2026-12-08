import type { Citation } from "../types/chat";
import type { Profile } from "../types/profile";

type Props = {
  citations: Citation[];
  profile: Profile | null;
};

export function SourceCitations({ citations, profile }: Props) {
  if (citations.length === 0) return null;

  const groups = new Map<string, Citation[]>();
  for (const citation of citations) {
    const key = JSON.stringify([citation.sourceId, citation.documentVersion]);
    const group = groups.get(key);
    if (group) group.push(citation);
    else groups.set(key, [citation]);
  }

  return (
    <div aria-label="Answer sources">
      <p>Sources</p>
      {Array.from(groups, ([key, passages]) => {
        const { sourceId, title } = passages[0];
        const experience = sourceId.startsWith("experience:")
          ? profile?.experience.find(entry => entry.id === sourceId.slice("experience:".length))
          : undefined;
        const dates = experience
          ? `${experience.startDate} – ${experience.endDate ?? "Present"}`
          : null;
        const prefix = experience && profile
          ? `${profile.name} worked as ${experience.title} at ${experience.company}, ${experience.startDate} to ${experience.endDate ?? "Present"}. `
          : null;
        const showDates = prefix && passages.every(({ text }) => text.startsWith(prefix));

        return (
          <details key={key}>
            <summary>{title}{showDates && ` · ${dates}`}</summary>
            {passages.map(({ chunkId, text }) => (
              <blockquote key={chunkId}>{showDates && prefix ? text.slice(prefix.length) : text}</blockquote>
            ))}
          </details>
        );
      })}
    </div>
  );
}
