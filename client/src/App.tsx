import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { io, Socket } from 'socket.io-client';
import { Activity, CalendarDays, ClipboardList, Clock3, HeartPulse, LogOut, Menu, Plus, ShieldCheck, Video, X, CheckCircle2, AlertCircle, LayoutDashboard } from 'lucide-react';
const API='http://localhost:5000/api';
type User={id:string;name:string;email:string;role:'PATIENT'|'DOCTOR';specialization?:string};
type Appointment={id:string;scheduledAt:string;reason:string;status:string;patient:{id:string;name:string};doctor:{id:string;name:string;specialization?:string}};
type RecordItem={id:string;diagnosis:string;prescription?:string;notes?:string;createdAt:string;patient:{name:string};doctor:{name:string}};
const api=axios.create({baseURL:API});
function App(){
 const [user,setUser]=useState<User|null>(()=>{try{return JSON.parse(localStorage.getItem('cb_user')||'null')}catch{return null}});
 const [token,setToken]=useState(localStorage.getItem('cb_token')||''); const [tab,setTab]=useState('overview'); const [appointments,setAppointments]=useState<Appointment[]>([]); const [records,setRecords]=useState<RecordItem[]>([]); const [doctors,setDoctors]=useState<User[]>([]); const [patients,setPatients]=useState<User[]>([]); const [busy,setBusy]=useState(false); const [notice,setNotice]=useState(''); const [error,setError]=useState(''); const [showBooking,setShowBooking]=useState(false); const [showRecord,setShowRecord]=useState(false); const [showVideo,setShowVideo]=useState(false);
 const [refreshToken,setRefreshToken]=useState(localStorage.getItem('cb_refresh_token')||'');
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [name,setName]=useState('');const [role,setRole]=useState<'PATIENT'|'DOCTOR'>('PATIENT');const [specialization,setSpecialization]=useState('');const [register,setRegister]=useState(false);
 const [doctorId,setDoctorId]=useState('');const [date,setDate]=useState('');const [reason,setReason]=useState('');const [patientId,setPatientId]=useState('');const [diagnosis,setDiagnosis]=useState('');const [prescription,setPrescription]=useState('');const [notes,setNotes]=useState('');
 const [mobileOpen,setMobileOpen]=useState(false);
 useEffect(()=>{api.defaults.headers.common.Authorization=token?`Bearer ${token}`:'';},[token]);
 useEffect(() => {
  let refreshPromise: Promise<{ token: string; refreshToken: string }> | null = null;

  const interceptorId = api.interceptors.response.use(
    response => response,
    async error => {
      const originalRequest = error.config as any;

      if (
        error.response?.status !== 401 ||
        !originalRequest ||
        originalRequest._retry
      ) {
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      const currentRefreshToken = localStorage.getItem('cb_refresh_token');

      if (!currentRefreshToken) {
        return Promise.reject(error);
      }

      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(API + '/auth/refresh', {
              refreshToken: currentRefreshToken
            })
            .then(({ data }) => ({
              token: data.token,
              refreshToken: data.refreshToken
            }))
            .finally(() => {
              refreshPromise = null;
            });
        }

        const fresh = await refreshPromise;

        localStorage.setItem('cb_token', fresh.token);
        localStorage.setItem('cb_refresh_token', fresh.refreshToken);

        setToken(fresh.token);
        setRefreshToken(fresh.refreshToken);

        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${fresh.token}`
        };

        return api(originalRequest);
      } catch (refreshError) {
        localStorage.removeItem('cb_token');
        localStorage.removeItem('cb_refresh_token');
        localStorage.removeItem('cb_user');

        setToken('');
        setRefreshToken('');
        setUser(null);

        return Promise.reject(refreshError);
      }
    }
  );

  return () => {
    api.interceptors.response.eject(interceptorId);
  };
}, []);
 useEffect(()=>{if(user&&token)loadData();},[user,token]);
 useEffect(()=>{if(notice||error){const t=setTimeout(()=>{setNotice('');setError('')},4200);return()=>clearTimeout(t)}},[notice,error]);
 async function loadData(){try{const [a,r]=await Promise.all([api.get('/appointments'),api.get('/records')]);setAppointments(a.data);setRecords(r.data);if(user?.role==='PATIENT'){const d=await api.get('/doctors');setDoctors(d.data);setDoctorId(d.data[0]?.id||'')}else{const p=await api.get('/patients');setPatients(p.data);setPatientId(p.data[0]?.id||'')}}catch(e:any){setError(e.response?.data?.error||'Could not load dashboard data')}}
async function submitAuth(e:React.FormEvent){
 e.preventDefault();
 setBusy(true);
 setError('');
 try{
   const path=register?'/auth/register':'/auth/login';
   const {data}=await axios.post(API+path,{name,email,password,role,specialization});
   localStorage.setItem('cb_token',data.token);
   localStorage.setItem('cb_refresh_token',data.refreshToken);
   localStorage.setItem('cb_user',JSON.stringify(data.user));
   setToken(data.token);
   setRefreshToken(data.refreshToken);
   setUser(data.user);
   setNotice(register?'Account created successfully':'Welcome back!');
 }catch(e:any){
   setError(e.response?.data?.error||'Unable to sign in. Check that the server is running.');
 }finally{
   setBusy(false);
 }}
async function logout(){
 try{
   if(refreshToken){
     await axios.post(API+'/auth/logout',{refreshToken});
   }
 }catch(e){
   console.error('Logout request failed',e);
 }finally{
   localStorage.removeItem('cb_token');
   localStorage.removeItem('cb_refresh_token');
   localStorage.removeItem('cb_user');
   setToken('');
   setRefreshToken('');
   setUser(null);
   setAppointments([]);
   setRecords([]);
 }
} 
async function book(e:React.FormEvent){e.preventDefault();try{await api.post('/appointments',{doctorId,scheduledAt:new Date(date).toISOString(),reason});setShowBooking(false);setReason('');setDate('');setNotice('Appointment request sent');loadData()}catch(e:any){setError(e.response?.data?.error||'Could not book appointment')}}
 async function saveRecord(e:React.FormEvent){e.preventDefault();try{await api.post('/records',{patientId,diagnosis,prescription,notes});setShowRecord(false);setDiagnosis('');setPrescription('');setNotes('');setNotice('Medical record saved');loadData()}catch(e:any){setError(e.response?.data?.error||'Could not save record')}}
 async function changeStatus(id:string,status:string){try{await api.patch(`/appointments/${id}/status`,{status});setNotice(`Appointment ${status.toLowerCase()}`);loadData()}catch(e:any){setError(e.response?.data?.error||'Could not update appointment')}}
 const upcoming=appointments.filter(a=>new Date(a.scheduledAt)>=new Date()&&a.status!=='CANCELLED').length;
 const nav=[{id:'overview',label:'Overview',icon:LayoutDashboard},{id:'appointments',label:'Appointments',icon:CalendarDays},{id:'records',label:'Medical records',icon:ClipboardList}];
 if(!user)return <div className="auth-page"><div className="auth-art"><div className="brand light"><span className="brand-icon"><HeartPulse/></span> CareBridge</div><div className="art-copy"><span className="eyebrow">HEALTHCARE, CONNECTED</span><h1>Better care.<br/>Closer to you.</h1><p>Book appointments, connect with doctors and keep your health information in one secure place.</p><div className="art-points"><span><ShieldCheck/> Privacy-minded access</span><span><Video/> Remote consultation tools</span><span><Activity/> Your care, organized</span></div></div><div className="art-bottom">A learning project demonstration · Not for emergency care</div></div><div className="auth-panel"><form className="auth-form" onSubmit={submitAuth}><div className="mobile-brand"><HeartPulse/> CareBridge</div><span className="eyebrow">WELCOME TO CAREBRIDGE</span><h2>{register?'Create your account':'Sign in to your account'}</h2><p className="muted">{register?'A few details and you are ready to get started.':'Access your healthcare dashboard.'}</p>{register&&<><label>Full name<input required minLength={2} value={name} onChange={e=>setName(e.target.value)} placeholder="Enter your name"/></label><label>Account type<select value={role} onChange={e=>setRole(e.target.value as any)}><option value="PATIENT">Patient</option><option value="DOCTOR">Doctor</option></select></label>{role==='DOCTOR'&&<label>Specialization<input value={specialization} onChange={e=>setSpecialization(e.target.value)} placeholder="e.g. Cardiologist"/></label>}</>}<label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label>{error&&<div className="inline-error"><AlertCircle size={16}/>{error}</div>}<button className="primary full" disabled={busy}>{busy?'Please wait...':register?'Create account':'Sign in'} <span>→</span></button><p className="switch-auth">{register?'Already have an account?':'New to CareBridge?'} <button type="button" onClick={()=>{setRegister(!register);setError('')}}>{register?'Sign in':'Create account'}</button></p><p className="fine-print">Demo application. Do not enter real medical or personal information.</p></form></div></div>;
 return <div className="app-shell"><aside className={`sidebar ${mobileOpen?'open':''}`}><div className="brand"><span className="brand-icon"><HeartPulse/></span> CareBridge</div><div className="side-label">WORKSPACE</div><nav>{nav.map(n=><button key={n.id} className={tab===n.id?'nav-item active':'nav-item'} onClick={()=>{setTab(n.id);setMobileOpen(false)}}><n.icon size={18}/>{n.label}</button>)}</nav><div className="side-help"><div className="help-icon"><ShieldCheck/></div><b>Your care matters</b><p>Keep your appointments and health information organized.</p></div><div className="profile"><div className="avatar">{user.name.slice(0,1).toUpperCase()}</div><div className="profile-info"><b>{user.name}</b><span>{user.role==='DOCTOR'?'Healthcare professional':'Patient account'}</span></div><button className="icon-button" onClick={logout} title="Sign out"><LogOut size={18}/></button></div></aside>
 <main className="main"><header className="topbar"><button className="icon-button menu-button" onClick={()=>setMobileOpen(!mobileOpen)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{nav.find(n=>n.id===tab)?.label||'Overview'}</b></div><div className="top-right"><span className="secure"><ShieldCheck size={15}/> Secure workspace</span><div className="avatar small">{user.name.slice(0,1).toUpperCase()}</div></div></header>
 <div className="content"><div className="welcome-row"><div><div className="eyebrow">{new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</div><h1>{tab==='overview'?`Good ${new Date().getHours()<12?'morning':new Date().getHours()<18?'afternoon':'evening'}, ${user.name.split(' ')[0]}`:nav.find(n=>n.id===tab)?.label}</h1><p className="muted">{tab==='overview'?'Here is your healthcare activity at a glance.':tab==='appointments'?'View and manage your scheduled consultations.':'Your health history and clinical notes in one place.'}</p></div>{user.role==='PATIENT'&&<button className="primary" onClick={()=>setShowBooking(true)}><Plus size={18}/> Book appointment</button>}{user.role==='DOCTOR'&&<button className="primary" onClick={()=>setShowRecord(true)}><Plus size={18}/> Add medical record</button>}</div>
 {tab==='overview'&&<><div className="stats-grid"><div className="stat-card"><div className="stat-icon teal"><CalendarDays/></div><div><span>All appointments</span><strong>{appointments.length}</strong><small>Across your account</small></div></div><div className="stat-card"><div className="stat-icon blue"><Clock3/></div><div><span>Upcoming</span><strong>{upcoming}</strong><small>Scheduled consultations</small></div></div><div className="stat-card"><div className="stat-icon purple"><ClipboardList/></div><div><span>Medical records</span><strong>{records.length}</strong><small>Saved health entries</small></div></div></div><div className="section-heading"><div><h3>Recent appointments</h3><p className="muted">Your latest consultation activity</p></div><button className="text-button" onClick={()=>setTab('appointments')}>View all →</button></div><AppointmentTable rows={appointments.slice(0,5)} role={user.role} onStatus={changeStatus} onVideo={()=>setShowVideo(true)}/><div className="section-heading records-heading"><div><h3>Recent medical records</h3><p className="muted">Latest diagnoses and prescriptions</p></div><button className="text-button" onClick={()=>setTab('records')}>View all →</button></div><RecordList records={records.slice(0,3)} role={user.role}/></>}
 {tab==='appointments'&&<><div className="panel"><div className="panel-head"><div><h3>Appointment schedule</h3><p className="muted">{appointments.length} total appointments</p></div></div><AppointmentTable rows={appointments} role={user.role} onStatus={changeStatus} onVideo={()=>setShowVideo(true)}/></div></>}
 {tab==='records'&&<div className="panel"><div className="panel-head"><div><h3>Electronic health records</h3><p className="muted">Records visible to your account</p></div>{user.role==='DOCTOR'&&<button className="secondary" onClick={()=>setShowRecord(true)}><Plus size={16}/> Add record</button>}</div><RecordList records={records} role={user.role}/></div>}
 <footer className="footer">CareBridge · Full Stack Web Development Major Project <span>Educational demonstration only</span></footer></div></main>
 {mobileOpen&&<div className="scrim" onClick={()=>setMobileOpen(false)}/>}
 {showBooking&&<Modal title="Book an appointment" close={()=>setShowBooking(false)}><form onSubmit={book} className="modal-form"><label>Choose a doctor<select required value={doctorId} onChange={e=>setDoctorId(e.target.value)}><option value="">Select doctor</option>{doctors.map(d=><option key={d.id} value={d.id}>{d.name}{d.specialization?` · ${d.specialization}`:''}</option>)}</select></label><label>Date and time<input required type="datetime-local" min={new Date(Date.now()+60000).toISOString().slice(0,16)} value={date} onChange={e=>setDate(e.target.value)}/></label><label>Reason for visit<textarea required minLength={3} rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Briefly describe why you need a consultation"/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowBooking(false)}>Cancel</button><button className="primary" disabled={!doctors.length}>Send request</button></div>{!doctors.length&&<p className="muted">No doctor accounts yet. Create a doctor account first.</p>}</form></Modal>}
 {showRecord&&<Modal title="Create medical record" close={()=>setShowRecord(false)}><form onSubmit={saveRecord} className="modal-form"><label>Select patient<select required value={patientId} onChange={e=>setPatientId(e.target.value)}><option value="">Select patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.name} · {p.email}</option>)}</select></label><label>Diagnosis<input required value={diagnosis} onChange={e=>setDiagnosis(e.target.value)} placeholder="Diagnosis or assessment"/></label><label>Prescription<textarea rows={2} value={prescription} onChange={e=>setPrescription(e.target.value)} placeholder="Medication and instructions (optional)"/></label><label>Additional notes<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Clinical notes (optional)"/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowRecord(false)}>Cancel</button><button className="primary" disabled={!patients.length}>Save record</button></div>{!patients.length&&<p className="muted">No patient accounts yet. Ask a patient to register first.</p>}</form></Modal>}
 {showVideo&&<VideoModal close={()=>setShowVideo(false)}/>}
 {notice&&<div className="toast success"><CheckCircle2 size={18}/>{notice}</div>}{error&&<div className="toast failure"><AlertCircle size={18}/>{error}<button onClick={()=>setError('')}><X size={15}/></button></div>}
 </div>
}
function AppointmentTable({rows,role,onStatus,onVideo}:{rows:Appointment[];role:string;onStatus:(id:string,s:string)=>void;onVideo:()=>void}){
  if(!rows.length)return <Empty icon={<CalendarDays/>} title="No appointments yet" text="Appointments you book or receive will appear here."/>;
  return <div className="table-wrap">
    <table>
      <thead>
        <tr>
          <th>{role==='PATIENT'?'DOCTOR':'PATIENT'}</th>
          <th>DATE & TIME</th>
          <th>REASON</th>
          <th>STATUS</th>
          <th>ACTION</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(a=><tr key={a.id}>
          <td>
            <div className="person-cell">
              <div className="mini-avatar">{(role==='PATIENT'?a.doctor.name:a.patient.name).slice(0,1)}</div>
              <div>
                <b>{role==='PATIENT'?a.doctor.name:a.patient.name}</b>
                <small>{role==='PATIENT'?(a.doctor.specialization||'Doctor'):'Patient'}</small>
              </div>
            </div>
          </td>
          <td>{new Date(a.scheduledAt).toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}</td>
          <td className="reason">{a.reason}</td>
          <td><span className={`status ${a.status.toLowerCase()}`}>{a.status}</span></td>
          <td>
            {role==='DOCTOR' ? (
              a.status==='PENDING' ? (
                <div className="action-group">
                  <button className="tiny-action" onClick={()=>onStatus(a.id,'CONFIRMED')}>Confirm</button>
                  <button className="tiny-action danger" onClick={()=>onStatus(a.id,'CANCELLED')}>Decline</button>
                </div>
              ) : a.status==='CONFIRMED' ? (
                <div className="action-group">
                  <button className="video-link" onClick={onVideo}>
                    <Video size={14}/> Join
                  </button>
                  <button className="tiny-action" onClick={()=>onStatus(a.id,'COMPLETED')}>
                    Complete
                  </button>
                </div>
              ) : (
                <span className="muted">—</span>
              )
            ) : a.status==='CONFIRMED' ? (
              <button className="video-link" onClick={onVideo}>
                <Video size={14}/> Join
              </button>
            ) : (
              <span className="muted">—</span>
            )}
          </td>
        </tr>)}
      </tbody>
    </table>
  </div>;
}function RecordList({records,role}:{records:RecordItem[];role:string}){if(!records.length)return <Empty icon={<ClipboardList/>} title="No medical records" text="Medical records will appear here when they are added to your account."/>;return <div className="record-list">{records.map(r=><div className="record-item" key={r.id}><div className="record-symbol"><ClipboardList/></div><div className="record-main"><div className="record-title"><b>{r.diagnosis}</b><span>{new Date(r.createdAt).toLocaleDateString()}</span></div><p>{role==='PATIENT'?`Recorded by ${r.doctor.name}`:`Patient: ${r.patient.name}`}</p>{r.prescription&&<div className="prescription"><b>Prescription:</b> {r.prescription}</div>}{r.notes&&<div className="record-notes">{r.notes}</div>}</div></div>)}</div>}
function Empty({icon,title,text}:{icon:React.ReactNode;title:string;text:string}){return <div className="empty-state"><div>{icon}</div><b>{title}</b><p>{text}</p></div>}
function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><div className="modal"><div className="modal-head"><h3>{title}</h3><button className="icon-button" onClick={close}><X/></button></div>{children}</div></div>}
function VideoModal({close}:{close:()=>void}){const local=useRef<HTMLVideoElement>(null);const remote=useRef<HTMLVideoElement>(null);const pc=useRef<RTCPeerConnection|null>(null);const socket=useRef<Socket|null>(null);const [state,setState]=useState('Connect with another participant using the same room name.');const [room,setRoom]=useState('carebridge-demo');const [joined,setJoined]=useState(false);
 async function join(){try{const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});if(local.current)local.current.srcObject=stream;const peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});pc.current=peer;stream.getTracks().forEach(t=>peer.addTrack(t,stream));peer.ontrack=e=>{if(remote.current)remote.current.srcObject=e.streams[0]};const s=io('http://localhost:5000');socket.current=s;s.emit('join-room',room);peer.onicecandidate=e=>{if(e.candidate)s.emit('webrtc-ice-candidate',{room,candidate:e.candidate})};s.on('webrtc-offer',async offer=>{await peer.setRemoteDescription(offer);const answer=await peer.createAnswer();await peer.setLocalDescription(answer);s.emit('webrtc-answer',{room,answer})});s.on('webrtc-answer',async answer=>{await peer.setRemoteDescription(answer)});s.on('webrtc-ice-candidate',async candidate=>{try{await peer.addIceCandidate(candidate)}catch{}});setJoined(true);setState('Camera and microphone connected. For a demo call, both participants must join the same room.');}catch{setState('Camera/microphone permission was blocked or unavailable. Allow access in your browser and try again.')}}
 async function call(){if(!pc.current||!socket.current)return;const offer=await pc.current.createOffer();await pc.current.setLocalDescription(offer);socket.current.emit('webrtc-offer',{room,offer});setState('Calling the other participant...');}
 function leave(){pc.current?.getSenders().forEach(s=>s.track?.stop());pc.current?.close();socket.current?.disconnect();if(local.current?.srcObject)(local.current.srcObject as MediaStream).getTracks().forEach(t=>t.stop());setJoined(false);close()}
 return <Modal title="Video consultation (demo)" close={leave}><div className="video-modal"><p className="muted">This WebRTC demo is not a medical service. Do not share sensitive health information.</p><label>Room name<input value={room} onChange={e=>setRoom(e.target.value)} disabled={joined}/></label><div className="video-grid"><div><video ref={local} autoPlay muted playsInline/><small>You</small></div><div><video ref={remote} autoPlay playsInline/><small>Other participant</small></div></div><p className="video-state">{state}</p><div className="modal-actions">{!joined?<button className="primary" onClick={join}>Enable camera & microphone</button>:<><button className="secondary" onClick={call}>Start call</button><button className="primary" onClick={leave}>Leave call</button></>}</div></div></Modal>}
export default App;
