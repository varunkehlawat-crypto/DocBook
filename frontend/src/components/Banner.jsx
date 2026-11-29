export default function Banner({ banner, onDismiss }) {
  if (!banner?.text) return null;
  return (
    <div
      className={`alert-banner ${banner.type === 'error' ? 'alert-error' : 'alert-success'}`}
      role={banner.type === 'error' ? 'alert' : 'status'}
    >
      <span>{banner.text}</span>
      <button
        type="button"
        className="banner-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss notification"
      >
        &times;
      </button>
    </div>
  );
}
