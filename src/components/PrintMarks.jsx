// Press-sheet furniture in the page margins: crop marks at the trim corners and, centered on the sheet edge,
// a process color bar with its overprints and a tint wedge between two registration targets. Purely decorative, so hidden from assistive tech.
const process = ['c', 'm', 'y', 'k'];
const overprints = ['b', 'r', 'g'];
const tints = [100, 80, 60, 40, 20, 10];

function RegistrationMark() {
  return (
    <svg className="registration-mark" viewBox="0 0 19 19" width="19" height="19" focusable="false">
      <circle cx="9.5" cy="9.5" r="5" fill="none" stroke="currentColor" />
      <circle cx="9.5" cy="9.5" r="1.75" fill="currentColor" />
      <path d="M9.5 0v19M0 9.5h19" stroke="currentColor" />
    </svg>
  );
}

export default function PrintMarks({ edge = 'head' }) {
  const foot = edge === 'foot';
  return (
    <div className={`print-band is-${edge}`} aria-hidden="true">
      <span className="crop-mark is-left" />
      <span className="crop-mark is-right" />
      {foot ? (
        <>
          <p className="print-slug is-left">Tai Kahn <i>/</i> Portfolio <i>/</i> Proof</p>
          <div className="print-center"><RegistrationMark /></div>
          <p className="print-slug is-right">Screen 45° <i>/</i> Process C M Y K</p>
        </>
      ) : (
        <div className="print-center">
          <RegistrationMark />
          <div className="color-bar">
            {process.map((ink) => <span key={ink} className={`ink-${ink}`} />)}
            <span className="color-bar-gap" />
            {overprints.map((ink) => <span key={ink} className={`ink-${ink}`} />)}
          </div>
          <div className="color-bar tint-wedge">
            {tints.map((tint) => <span key={tint} style={{ '--tint': `${tint}%` }} />)}
          </div>
          <RegistrationMark />
        </div>
      )}
    </div>
  );
}
