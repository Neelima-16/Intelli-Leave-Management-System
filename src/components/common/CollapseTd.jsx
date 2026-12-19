import React from 'react';

/**
 * Table cell wrapper enabling smooth Delete Collapse (grid-template-rows 1fr -> 0fr)
 * on its parent `<tr className="ui-row-collapsing">`.
 */
export function CollapseTd({ children, className, ...rest }) {
  return (
    <td className={className} {...rest}>
      <div className="ui-collapse-cell">
        <div className="ui-collapse-inner">{children}</div>
      </div>
    </td>
  );
}
