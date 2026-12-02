'use client';

import RequestDialog,{type RequestAction} from './RequestDialog';
import {fields} from '@/lib/fields';
import {emptyAdminFilters,filterAdminRows,paymentMethodOptions,policyOptions} from '@/lib/admin-filters';
import { useEffect, useRef, useState } from 'react';
import { SessionProvider, useSession, signIn, signOut } from 'next-auth/react';

type Row = Record<string,string> & {
  id: string;
  date: string;
  name: string;
  email: string;
  phone: string;
  method: string;
  reference: string;
  status: string;
  reason: string;
};

type Admin = {
  email: string;
  role: string;
  active: boolean;
};

function Panel() {
  const { data: session, status } = useSession();
  const [requestAction,setRequestAction]=useState<RequestAction|null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const resultsRef=useRef<HTMLParagraphElement>(null);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [filters,setFilters]=useState(emptyAdminFilters);
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(10);
  useEffect(()=>{setPage(1);},[filters,pageSize]);
  useEffect(()=>{setPage(previous=>Math.min(previous,Math.max(1,Math.ceil(filterAdminRows(rows,filters).length/pageSize))));},[rows,filters,pageSize]);

  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('REVIEWER');

  async function call(action: string, data: object = {}) {
    const r = await fetch('/api/admin/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const j = await r.json();

    if (!r.ok) throw Error(j.error);
    return j;
  }

  async function load() {
    try {
      const j = await call('overview');
      setRows(j.rows);
      setRole(j.role);

      if (j.role === 'ADMIN') {
        setAdmins((await call('admins')).admins);
      }

      setError('');
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => {
    if (status === 'authenticated') load();
  }, [status]);

  async function submitRequestAction(action:RequestAction,reason:string){
    if(action.kind==='details')return;
    if(action.kind==='APPROVED'||action.kind==='REJECTED')await call('review',{id:action.row.id,decision:action.kind,reason});
    else await call(action.kind,{id:action.row.id});
    await load();
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();

    try {
      await call('addAdmin', { targetEmail: newEmail, role: newRole });
      setNewEmail('');
      await load();
    } catch (e) {
      alert(String(e));
    }
  }

  if (status === 'loading') {
    return <main className='admin' id='main-content' tabIndex={-1} role='status'>Cargando…</main>;
  }

  if (!session) {
    return (
      <main className='login' id='main-content' tabIndex={-1}>
        <h1>🔐 Administración ASVO</h1>
        <p>Acceso exclusivo para cuentas de Google autorizadas.</p>
        <button className='cta' onClick={() => signIn('google')}>
          Ingresar con Google
        </button>
        <p>
          <a href='/'>← Volver al formulario</a>
        </p>
      </main>
    );
  }

  const visible=filterAdminRows(rows,filters);
  const pageCount=Math.max(1,Math.ceil(visible.length/pageSize));
  const currentPage=Math.min(page,pageCount);
  const pageStart=(currentPage-1)*pageSize;
  const pageRows=visible.slice(pageStart,pageStart+pageSize);
  function changePage(next:number){
    setPage(Math.max(1,Math.min(next,pageCount)));
    requestAnimationFrame(()=>resultsRef.current?.focus());
  }

  const hasFilters=Object.values(filters).some(value=>value.trim());
  const methods=paymentMethodOptions(rows);
  const policies=policyOptions(rows);
  const approved = rows.filter((r) => r.status === 'APPROVED').length;

  return (
    <main className='admin' id='main-content' tabIndex={-1}>
      <div className='admin-head'>
        <div>
          <h1>Panel de pólizas ASVO</h1>
          <p>
            {session.user?.email} · {role === 'ADMIN' ? 'Administrador' : 'Revisor'}
          </p>
        </div>
        <div>
          <button onClick={load}>Actualizar</button>{' '}
          <button onClick={() => signOut({ callbackUrl: '/' })}>Salir</button>
        </div>
      </div>

      {error && <p className='error' role='alert'>{error}</p>}

      <p className='admin-summary-note'>Resumen general · todas las solicitudes</p>
      <div className='stats'>
        {[
          ['Inscripciones', rows.length],
          ['Pendientes', rows.filter((r) => r.status === 'PENDING').length],
          ['Confirmadas', approved],
          ['Recaudación verificada', '₡'+rows.filter(r=>r.status==='APPROVED').reduce((sum,r)=>sum+Number(r.selectedPolicy || 0),0).toLocaleString('es-CR')],
        ].map(([label, val]) => (
          <div key={label}>
            <strong>{val}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <div className='panel'>
        <div className='admin-head'>
          <h2 id="requests-title">Solicitudes de renovación</h2>
          <button
            onClick={() => {
              const data = [
                ['Código', 'Fecha', 'Estado', 'Motivo', 'Dirección anterior', ...fields.map(f=>f.label)],
                ...visible.map(r=>[r.id,r.date,r.status,r.reason,r.province?'':r.address,...fields.map(f=>r[f.name])]),
              ]
                .map((a) =>
                  a
                    .map((v) => {const text=String(v || '');return '"' + (/^[=+@\-]/.test(text)?"'":'') + text.replace(/"/g, '""') + '"';})
                    .join(','),
                )
                .join('\r\n');
              const url = URL.createObjectURL(
                new Blob(['\uFEFF' + data], {
                  type: 'text/csv;charset=utf-8',
                }),
              );
              const a = document.createElement('a');
              a.href = url;
              a.download = 'renovaciones-polizas.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Exportar resultados CSV
          </button>
        </div>

        <div className="admin-filters" role="search" aria-label="Filtrar solicitudes">
          <label className="admin-search">Buscar solicitud<input type="search" placeholder="Nombre, correo, identificación, referencia…" value={filters.search} onChange={event=>setFilters(previous=>({...previous,search:event.target.value}))}/></label>
          <label>Estado<select value={filters.status} onChange={event=>setFilters(previous=>({...previous,status:event.target.value}))}><option value="">Todos los estados</option><option value="PENDING">Pendiente</option><option value="APPROVED">Confirmado</option><option value="REJECTED">Rechazado</option></select></label>
          <label>Póliza<select value={filters.policy} onChange={event=>setFilters(previous=>({...previous,policy:event.target.value}))}><option value="">Todas las pólizas</option>{policies.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label>Método de pago<select value={filters.method} onChange={event=>setFilters(previous=>({...previous,method:event.target.value}))}><option value="">Todos los métodos</option>{methods.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        </div>
        <div className="filter-results"><p ref={resultsRef} tabIndex={-1} role="status" aria-live="polite">Mostrando <strong>{visible.length?pageStart+1:0}–{Math.min(pageStart+pageSize,visible.length)}</strong> de {visible.length} resultados · {rows.length} solicitudes en total</p><button type="button" onClick={()=>setFilters({...emptyAdminFilters})} disabled={!hasFilters}>Limpiar filtros</button></div>

        <p className="table-scroll-hint" id="requests-scroll-help">Si la tabla no cabe en la pantalla, deslizá horizontalmente para ver todas las columnas.</p>
        <div className='scroll' role='region' aria-labelledby='requests-title' aria-describedby='requests-scroll-help' tabIndex={0}>
          <table className="requests-table"><caption className="sr-only">Solicitudes de renovación que coinciden con los filtros seleccionados</caption>
            <thead>
              <tr>
                <th scope="col">Persona voluntaria</th>
                <th scope="col">Pago</th>
                <th scope="col">Estado</th>
                <th scope="col">Comprobante</th>
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {!visible.length&&<tr><td colSpan={5} className="empty-results">{rows.length?'No hay solicitudes que coincidan con estos filtros.':'Todavía no hay solicitudes registradas.'}</td></tr>}
              {pageRows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Persona voluntaria">
                    <b>{r.name}</b>
                    <small>
                      {r.email}
                      <br />
                      {r.phone}
                      <br />
                      {r.id}
                    </small>
                  </td>
                  <td data-label="Pago">
                    <span className="payment-method">{r.method}</span>
                    <small>Referencia: {r.reference || 'Sin referencia'}</small><small>Póliza a pagar: ₡{Number(r.selectedPolicy).toLocaleString("es-CR")}</small>
                  </td>
                  <td data-label="Estado">
                    <span className={'badge ' + r.status}>
                      {r.status === 'PENDING'
                        ? 'Pendiente'
                        : r.status === 'APPROVED'
                          ? 'Confirmado'
                          : 'Rechazado'}
                    </span>
                    <small>{r.reason}</small><details className="request-mail-details"><summary>Notificaciones</summary><small>Enlace de consulta: {r.statusEmailStatus==='SENT'?'Correo reenviado':r.statusEmailStatus==='ERROR'?'No se pudo reenviar':'Incluido en los nuevos correos'}</small>
                    <small>Correo de recepción: {r.receivedEmailStatus==='SENT'?'Enviado':r.receivedEmailStatus==='ERROR'?'No enviado; revisar Apps Script':r.receivedEmailStatus==='PENDING'?'Pendiente':'Sin registro'}</small>
                    {r.status==='REJECTED'&&<small>Correo de rechazo: {r.rejectionEmailStatus==='SENT'?'Enviado':r.rejectionEmailStatus==='ERROR'?'No enviado; reenviar enlace':'Sin registro'}</small>}
                    {r.reuploadEmailStatus&&<small>Correo de nuevo comprobante: {r.reuploadEmailStatus==='SENT'?'Enviado':'No enviado'}</small>}
                    {r.status==='APPROVED'&&<small>Correo de aprobación: {r.paymentEmailStatus==='SENT'?'Enviado':r.paymentEmailStatus==='ERROR'?'No enviado; revisar Apps Script':'Sin registro'}</small>}</details>
                  </td>
                  <td data-label="Comprobante">
                    <a target="_blank" rel="noopener noreferrer" href={'/api/receipt/'+encodeURIComponent(r.id)}>Ver comprobante ↗</a>
                    <button type="button" className="request-details-button" aria-label={'Ver detalle de '+r.name} onClick={()=>setRequestAction({row:r,kind:'details'})}>Ver detalle e historial</button>
                  </td>
                  <td data-label="Acciones" className="request-actions-cell">
                    <div className="request-actions" role="group" aria-label={'Acciones para '+r.name}>
                      {r.status === 'PENDING' && <div className="review-actions">
                        <button className="approve-action" aria-label={'Aprobar pago de '+r.name} onClick={() => setRequestAction({row:r,kind:'APPROVED'})}>✓ Aprobar</button>
                        <button className="reject-action" aria-label={'Rechazar comprobante de '+r.name} onClick={() => setRequestAction({row:r,kind:'REJECTED'})}>✕ Rechazar</button>
                      </div>}
                      <details className="request-more-actions">
                        <summary>Más acciones</summary>
                        <div className="request-secondary-actions">
                          <button aria-label={'Enviar enlace de consulta a '+r.name} onClick={()=>setRequestAction({row:r,kind:'sendStatusLink'})}>Enviar enlace de consulta</button>
                          {r.status==='REJECTED'&&<button aria-label={'Reenviar enlace para corregir comprobante a '+r.name} onClick={()=>setRequestAction({row:r,kind:'resendRejection'})}>Reenviar enlace de corrección</button>}
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <nav className="admin-pagination" aria-label="Paginación de solicitudes">
          <label>Solicitudes por página<select value={pageSize} onChange={event=>setPageSize(Number(event.target.value))}>{[10,25,50].map(size=><option key={size} value={size}>{size}</option>)}</select></label>
          <span role="status">Página {currentPage} de {pageCount}</span>
          <div className="pagination-buttons">
            <button type="button" disabled={currentPage===1} onClick={()=>changePage(1)} aria-label="Primera página de solicitudes">Primera</button>
            <button type="button" disabled={currentPage===1} onClick={()=>changePage(currentPage-1)}>Anterior</button>
            <button type="button" disabled={currentPage===pageCount} onClick={()=>changePage(currentPage+1)}>Siguiente</button>
            <button type="button" disabled={currentPage===pageCount} onClick={()=>changePage(pageCount)} aria-label="Última página de solicitudes">Última</button>
          </div>
        </nav>
      </div>

      <RequestDialog action={requestAction} onClose={()=>setRequestAction(null)} onSubmit={submitRequestAction}/>
      {role === 'ADMIN' && (
        <div className='panel'>
          <h2>Administrar accesos</h2>
          <form className='admin-add' onSubmit={add}>
            <label>Correo de la cuenta Google<input
              type='email'
              placeholder='Cuenta Google'
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
            </label><label>Rol de acceso<select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
            >
              <option value='REVIEWER'>Revisor</option>
              <option value='ADMIN'>Administrador</option>
            </select></label>
            <button>Agregar</button>
          </form>
          {admins.map((a) => (
            <div className='admin-row' key={a.email}>
              {a.email} · {a.role} {a.active ? '' : '(deshabilitado)'}
              {a.email !== 'asvoorg@gmail.com' && a.active && (
                <button
                  onClick={async () => {
                    if (confirm('¿Deshabilitar?')) {
                      await call('removeAdmin', { targetEmail: a.email });
                      await load();
                    }
                  }}
                >
                  Deshabilitar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export default function Admin() {
  return (
    <SessionProvider>
      <Panel />
    </SessionProvider>
  );
}
