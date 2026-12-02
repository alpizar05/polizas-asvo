'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {fields} from '@/lib/fields';
import ReviewHistory from './ReviewHistory';
export type RequestAction={row:Record<string,string>;kind:'details'|'APPROVED'|'REJECTED'|'sendStatusLink'|'resendRejection'};
export default function RequestDialog({action,onClose,onSubmit}:{action:RequestAction|null;onClose:()=>void;onSubmit:(action:RequestAction,reason:string)=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null);const id=useId();
 const [reason,setReason]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 useEffect(()=>{if(!action)return;const previous=document.activeElement as HTMLElement|null;setReason('');setError('');dialog.current?.showModal();return()=>{dialog.current?.close();if(previous?.isConnected)previous.focus({preventScroll:true});};},[action]);
 if(!action)return null;
 const {row,kind}=action;const readOnly=kind==='details';
 const title=readOnly?'Detalle de la solicitud':kind==='APPROVED'?'Aprobar pago':kind==='REJECTED'?'Rechazar comprobante':kind==='sendStatusLink'?'Enviar enlace de consulta':'Reenviar enlace de corrección';
 function close(){if(!busy)onClose();}
 return <dialog ref={dialog} className="request-dialog" aria-labelledby={id} onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget)close();}}>
  <form onSubmit={async event=>{event.preventDefault();if(busy)return;setBusy(true);setError('');try{await onSubmit(action,reason.trim());onClose();}catch(e){setError(e instanceof Error?e.message:'No se pudo completar la acción.');}finally{setBusy(false);}}} aria-busy={busy}>
   <header className="request-dialog-heading"><h2 id={id}>{title}</h2><button type="button" aria-label="Cerrar" disabled={busy} onClick={close}>×</button></header>
   <div className="request-dialog-body"><p className="request-dialog-person"><strong>{row.name}</strong><small>{row.id}</small></p>
   {readOnly?<><dl className="request-facts">{fields.map(field=><div key={field.name}><dt>{field.label}</dt><dd>{row[field.name]||'Sin indicar'}</dd></div>)}{row.address&&!row.province&&<div><dt>Dirección anterior</dt><dd>{row.address}</dd></div>}</dl>{row.reason&&<p><b>Motivo de revisión:</b> {row.reason}</p>}<details><summary>Notificaciones</summary><p>Recepción: {row.receivedEmailStatus||'Sin registro'}</p><p>Aprobación: {row.paymentEmailStatus||'Sin registro'}</p><p>Rechazo: {row.rejectionEmailStatus||'Sin registro'}</p><p>Enlace de consulta: {row.statusEmailStatus||'Sin registro'}</p><p>Nuevo comprobante: {row.reuploadEmailStatus||'Sin registro'}</p></details><a target="_blank" rel="noopener noreferrer" href={'/api/receipt/'+encodeURIComponent(row.id)}>Ver comprobante ↗</a><ReviewHistory id={row.id} value={row.reviewHistory}/></>:kind==='APPROVED'||kind==='REJECTED'?<><p>{kind==='APPROVED'?'Confirmá que revisaste el comprobante y que el pago es correcto.':'Indicá el motivo que recibirá la persona para corregir el comprobante.'}</p><label htmlFor={id+'-reason'}>{kind==='REJECTED'?'Motivo del rechazo (obligatorio)':'Observaciones (opcional)'}</label><textarea id={id+'-reason'} value={reason} onChange={e=>setReason(e.target.value)} required={kind==='REJECTED'} maxLength={1000} rows={3}/></>:<p>Se enviará un nuevo enlace al correo registrado. El enlace anterior de este tipo quedará invalidado.</p>}
   {error&&<p className="error" role="alert">{error}</p>}</div>
   <footer className="request-dialog-footer"><button type="button" disabled={busy} onClick={close}>{readOnly?'Cerrar':'Cancelar'}</button>{!readOnly&&<button className={kind==='REJECTED'?'reject-action':'approve-action'} disabled={busy||(kind==='REJECTED'&&!reason.trim())}>{busy?'Procesando…':kind==='APPROVED'?'Confirmar aprobación':kind==='REJECTED'?'Confirmar rechazo':'Enviar enlace'}</button>}</footer>
  </form>
 </dialog>;
}
