export default function ProfileSection({
  icon: Icon,
  title,
  description,
  children,
  className = "",
}) {
  return (
    <section className={`profile-section ${className}`}>
      <div className="profile-section-heading">
        {Icon && (
          <span className="profile-section-icon">
            <Icon size={18} aria-hidden="true" />
          </span>
        )}
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
