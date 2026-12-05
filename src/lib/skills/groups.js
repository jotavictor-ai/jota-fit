export const MAP_GROUPS = [
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Pernas' },
  { id: 'transversal', label: 'Core e mobilidade' },
]

export function tracksForGroup(tracks, group) {
  return tracks.filter((track) =>
    track.group === group || (track.group === 'push-pull' && (group === 'push' || group === 'pull')))
}

export function trailBranches(skills) {
  const main = skills.filter((skill) => !skill.variantOf)
  return main.map((skill) => ({ skill, variants: skills.filter((candidate) => candidate.variantOf === skill.id) }))
}
