function GameModal({ title, emoji, onClose, children }) {
  return (
    <div className="pzg-overlay" onClick={onClose}>
      <div className="pzg-panel" onClick={(e) => e.stopPropagation()}>
        <div className="pzg-panel-head">
          <div className="pzg-panel-title">
            <span className="pzg-panel-emoji">{emoji}</span>
            {title}
          </div>
          <button className="pzg-close" onClick={onClose} type="button" aria-label="Close game">
            ✕
          </button>
        </div>
        <div className="pzg-panel-body">{children}</div>
      </div>
    </div>
  );
}

export default GameModal;