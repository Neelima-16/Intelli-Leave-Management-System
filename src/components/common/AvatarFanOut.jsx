import React from 'react';

function getInitials(name) {
  const parts = String(name || '')
    .replace(/\b(Dr|Mr|Ms|Mrs)\.\s*/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Avatar Fan-Out: overlapping stacked monogram discs spread cleanly apart when hovered or focused.
 */
export function AvatarFanOut({
  people = [],
  maxVisible = 5,
  label = 'Team & Faculty Avatars',
  size = 'md',
}) {
  const visible = people.slice(0, maxVisible);
  const extraCount = Math.max(0, people.length - visible.length);

  if (visible.length === 0) return null;

  return (
    <div
      className={`ui-avatar-fan ui-avatar-fan--${size}`}
      role="group"
      aria-label={label}
      tabIndex={0}
    >
      {visible.map((person, index) => {
        const tone = person.tone || 'faculty';
        const initials = person.initials || getInitials(person.name);
        const title = person.role ? `${person.name} (${person.role})` : person.name;
        return (
          <span
            key={person.id || `${person.name}-${index}`}
            className={`ui-avatar-fan__item ui-avatar-fan__item--${tone}`}
            style={{ '--fan-idx': index }}
            title={title}
            data-tip={person.name}
          >
            {initials}
          </span>
        );
      })}
      {extraCount > 0 && (
        <span
          className="ui-avatar-fan__item ui-avatar-fan__item--extra"
          style={{ '--fan-idx': visible.length }}
          title={`${extraCount} more`}
        >
          +{extraCount}
        </span>
      )}
    </div>
  );
}
