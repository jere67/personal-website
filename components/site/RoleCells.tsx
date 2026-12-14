import type { Role } from '@/lib/content/schema';

/** The date cell shared by the Home and Experience tables. */
export function DateCell({ role }: { role: Role }) {
  return (
    <td className="c-date" role="cell">
      {role.dates}
      {role.current && <span className="sr"> (current)</span>}
    </td>
  );
}

/** The two-line role cell shared by the Home and Experience tables. */
export function RoleCell({ role }: { role: Role }) {
  return (
    <td className="c-role" role="cell">
      <span className="r-title">{role.role}</span>
      {role.team && <span className="r-team">{role.team}</span>}
    </td>
  );
}

/**
 * The column headings of a roles table.
 * The explicit roles here and on every row keep the table a table for a screen reader on narrow screens, where
 * the stylesheet lays each row out as a block.
 */
export function RolesHead() {
  return (
    <thead role="rowgroup">
      <tr role="row">
        <th scope="col" role="columnheader" className="c-date">Dates</th>
        <th scope="col" role="columnheader" className="c-org">Organisation</th>
        <th scope="col" role="columnheader">Role</th>
      </tr>
    </thead>
  );
}
