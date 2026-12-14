// While the editor reads the newest version: the frame of the editor, quiet, so the page does not jump when it arrives.
export default function Loading() {
  return (
    <div className="ed-app ed-loading" role="status">
      <header className="ed-top">
        <p className="ed-brand">Editor</p>
      </header>
      <p className="ed-loading-text">Opening the editor</p>
    </div>
  );
}
