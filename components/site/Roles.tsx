'use client';

import { useState } from 'react';
import type { Role } from '@/data/content';
import { Logo } from './Img';
import { Brackets } from './Marks';
import { DateCell, RoleCell, RolesHead } from './RoleCells';
import { useLayout } from './useLayout';

function RoleDetail({ role }: { role: Role }) {
  return (
    <div id="roleSlot">
      <h2 className="sr">Selected role</h2>
      <div className="role-detail plate" id="roleDetail" aria-live="polite">
        <div className="rd-head">
          <Logo name={role.logo} large />
          <div>
            <h3>{role.org}</h3>
            <p className="rd-role">{[role.role, role.team].filter(Boolean).join(', ')}</p>
          </div>
          <p className="lab">{role.dates}<span className="rd-place">{role.place}</span></p>
        </div>
        {role.note && <p className="rd-note">{role.note}</p>}
        <Brackets />
      </div>
    </div>
  );
}

/**
 * The roles table of the Experience page. Choosing a row shows its detail: under the table on the fixed frame,
 * and directly under the chosen row on the flowing layout, where the foot of the table would be off the screen
 * and a tap would seem to do nothing.
 */
export function Roles({ roles }: { roles: Role[] }) {
  const [chosen, setChosen] = useState(0);
  const flow = useLayout() === 'flow';
  const detail = <RoleDetail role={roles[chosen]} />;

  return (
    <>
      <div className="ledger roles">
        <table aria-label="Roles" role="table">
          <RolesHead />
          <tbody role="rowgroup">
            {roles.flatMap((role, i) => [
              // The button inside the row covers the keyboard; the row itself is a larger target for a pointer.
              <tr key={role.org} role="row" onClick={() => setChosen(i)}>
                <DateCell role={role} />
                <th scope="row" role="rowheader">
                  <button type="button" className="org" aria-pressed={i === chosen} aria-controls="roleDetail">
                    <Logo name={role.logo} /><span>{role.org}</span>
                  </button>
                </th>
                <RoleCell role={role} />
              </tr>,
              flow && i === chosen && (
                <tr key="detail" className="rd-row" role="row">
                  <td role="cell" colSpan={3}>{detail}</td>
                </tr>
              ),
            ])}
          </tbody>
        </table>
      </div>
      {!flow && detail}
    </>
  );
}
