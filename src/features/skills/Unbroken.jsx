// Texto que pode quebrar linha, mas nunca no hífen de "L-sit" ou "Push-up": cada palavra com hífen fica inteira.
export function Unbroken({ text }) {
  return String(text ?? '')
    .split(/(\S*-\S*)/)
    .map((part, index) =>
      part.includes('-') ? (
        <span key={index} className="whitespace-nowrap">
          {part}
        </span>
      ) : (
        part
      ),
    )
}
