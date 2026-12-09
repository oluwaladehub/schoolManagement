import { LoadingState } from './components/ui/loading-state'
import { Skeleton } from './components/ui/skeleton'
import { Spinner } from './components/ui/spinner'
import { useCallback, useEffect, useState } from 'react'
import { Icon } from './components/Icon'
import { client, message, money, periodLabel, schoolRpc, teacherLoginEmail, type TeacherPortalAssignment, type TeacherPortalData, type TeacherPortalStudent } from './lib/school-api'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Page = 'dashboard' | 'students' | 'results' | 'guardians' | 'profile'
type Draft = { ca: string; exam: string; published: boolean; expected: string | null }
const draftKey = (student: string, subject: string) => `${student}:${subject}`

export default function App() {
  const [status,setStatus]=useState<'loading'|'out'|'teacher'>('loading'),[error,setError]=useState(''),[name,setName]=useState('Teacher')
  const verify=useCallback(async()=>{if(!supabase){setStatus('out');return}try{const auth=await client().auth.getUser();if(auth.error||!auth.data.user){setStatus('out');return}const profile=await client().from('profiles').select('display_name,role,is_active').eq('id',auth.data.user.id).single();if(profile.error)throw profile.error;if(profile.data.role!=='teacher'||!profile.data.is_active){setError('This workspace requires an active teacher account.');setStatus('out');return}setName(profile.data.display_name);setError('');setStatus('teacher')}catch(e){setError(message(e));setStatus('out')}},[])
  useEffect(()=>{const initial=setTimeout(()=>void verify(),0);const listener=supabase?.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')setStatus('out');else setTimeout(()=>void verify(),0)});return()=>{clearTimeout(initial);listener?.data.subscription.unsubscribe()}},[verify])
  if(status==='loading')return <LoadingState variant="screen" label="Opening workspace" />
  if(status==='out')return <Login error={error} signedIn={verify}/>
  return <TeacherWorkspace profileName={name} signOut={()=>void client().auth.signOut()}/>
}

const demoAutoLogin = import.meta.env.VITE_DEMO_AUTO_LOGIN === 'true'
const demoTeacherPhone = import.meta.env.VITE_DEMO_TEACHER_PHONE?.trim() || ''
const demoTeacherPassword = import.meta.env.VITE_DEMO_TEACHER_PASSWORD || ''

function Login({error,signedIn}:{error:string;signedIn:()=>Promise<void>}){
  const [phone,setPhone]=useState(''),[password,setPassword]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  async function submit(e:React.FormEvent){
    e.preventDefault();setBusy(true);setNotice('')
    try{
      if(demoAutoLogin){
        if(!demoTeacherPhone||!demoTeacherPassword){setNotice('Set VITE_DEMO_TEACHER_PHONE and VITE_DEMO_TEACHER_PASSWORD in your env file.');return}
        const result=await client().auth.signInWithPassword({email:teacherLoginEmail(demoTeacherPhone),password:demoTeacherPassword})
        if(result.error)throw result.error
        await signedIn();return
      }
      const result=await client().auth.signInWithPassword({email:teacherLoginEmail(phone),password})
      if(result.error)throw result.error
      await signedIn()
    }catch(e){setNotice(message(e))}finally{setBusy(false)}
  }
  return <main className="auth-page"><section className="auth-brand"><div className="brand-mark">W</div><div className="auth-copy"><span>Teacher portal</span><h1>Teach. Record.<br/><em>Guide.</em></h1><p>Your classes, learners and academic records in one focused workspace.</p></div><small>Wesley Nursery & Primary School</small></section><section className="auth-form"><form className="login-card" onSubmit={submit}><span className="login-icon"><Icon name="user" size={26}/></span><small className="eyebrow">Teacher portal</small><h2>Welcome back</h2><p>{demoAutoLogin?'Click below to enter the teacher workspace.':'Use the phone number and password assigned by the administrator.'}</p>{!demoAutoLogin&&<><label>Phone number<input type="tel" required placeholder="+234…" value={phone} onChange={e=>setPhone(e.target.value)}/></label><label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label></>}{(notice||error)&&<p className="error-text">{notice||error}</p>}<button className="primary" disabled={busy}>{busy?<><Spinner aria-hidden="true" /> Signing in…</>:'Sign in'}</button>{!isSupabaseConfigured&&<p className="error-text">Supabase is not configured.</p>}</form></section></main>
}

function TeacherWorkspace({profileName,signOut}:{profileName:string;signOut:()=>void}){
  const [page,setPage]=useState<Page>('dashboard'),[collapsed,setCollapsed]=useState(false),[mobileOpen,setMobileOpen]=useState(false),[data,setData]=useState<TeacherPortalData|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true)
  const load=useCallback(async()=>{setLoading(true);try{setData(await schoolRpc('teacher_portal',{p_period:null}));setError('')}catch(e){setError(message(e))}finally{setLoading(false)}},[])
  useEffect(()=>{const initial=setTimeout(()=>void load(),0);const focus=()=>void load();window.addEventListener('focus',focus);return()=>{clearTimeout(initial);window.removeEventListener('focus',focus)}},[load])
  const items:[Page,string,Parameters<typeof Icon>[0]['name']][]=[['dashboard','Dashboard','dashboard'],['students','My students','students'],['results','Enter results','results'],['guardians','Guardians','guardians'],['profile','My profile','user']]
  return <div className={`portal ${collapsed?'collapsed':''}`}><aside className={`sidebar ${mobileOpen?'open':''}`}><header><span className="logo">W</span><div className="sidebar-copy"><strong>Wesley</strong><small>Teacher workspace</small></div></header><button className="collapse-button" onClick={()=>setCollapsed(v=>!v)} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'}><Icon name={collapsed?'expand':'collapse'} size={17}/></button><nav>{items.map(([id,label,icon])=><button key={id} className={page===id?'active':''} title={collapsed?label:undefined} onClick={()=>{setPage(id);setMobileOpen(false)}}><Icon name={icon}/><span className="sidebar-copy">{label}</span></button>)}</nav><footer><span className="profile-dot">{profileName.slice(0,1)}</span><div className="sidebar-copy"><strong>{profileName}</strong><small>Teacher</small></div><button onClick={signOut} aria-label="Sign out"><Icon name="logout" size={18}/></button></footer></aside>{mobileOpen&&<button className="scrim" onClick={()=>setMobileOpen(false)} aria-label="Close menu"/>}<main className="main"><header className="topbar"><button className="menu" onClick={()=>setMobileOpen(true)}><Icon name="menu"/></button><div><small>Current academic period</small><strong>{data?periodLabel(data.period):<Skeleton className="ui-inline-skeleton" />}</strong></div><button className="refresh" disabled={loading} aria-busy={loading} onClick={()=>void load()}>{loading ? <Spinner aria-label="Refreshing records" /> : <Icon name="refresh" size={17}/>} Refresh</button></header>{error&&<div className="alert"><Icon name="warning"/> {error}</div>}<div className="content">{loading&&!data?<LoadingState variant="cards" label="Loading teacher records" />:data&&<PageContent page={page} data={data} reload={load} navigate={setPage}/>}</div></main></div>
}

function PageContent({page,data,reload,navigate}:{page:Page;data:TeacherPortalData;reload:()=>Promise<void>;navigate:(p:Page)=>void}){
  if(page==='students')return <Students data={data}/>
  if(page==='results')return <Results data={data} reload={reload}/>
  if(page==='guardians')return <Guardians data={data}/>
  if(page==='profile')return <Profile data={data}/>
  const active=data.students.filter(s=>s.status==='active'),owing=active.filter(s=>s.parentDue>0),left=data.students.filter(s=>s.status==='left')
  return <>
    <section className="teacher-hero">
      <TeacherPhoto data={data}/>
      <div className="teacher-hero-copy">
        <small className="eyebrow">Teacher dashboard</small>
        <h1>Welcome, {data.teacher.name.split(' ')[0]}</h1>
        <p>{data.teacher.title} · {periodLabel(data.period)}</p>
      </div>
      <div className="teacher-hero-actions">
        <button type="button" className="hero-btn-amber" onClick={()=>navigate('results')}>Enter results</button>
        <button type="button" className="hero-btn-ghost" onClick={()=>navigate('students')}>My students</button>
      </div>
    </section>
    <section className="stats"><Stat icon="students" label="Active students" value={active.length}/><Stat icon="money" label="Students owing" value={owing.length} danger/><Stat icon="warning" label="Students left" value={left.length}/><Stat icon="book" label="Assigned subjects" value={data.assignments.length}/></section>
    <section className="dashboard-grid">
      <article className="panel">
        <div className="panel-head"><div><h2>Class overview</h2><p className="muted">Students and subjects grouped from your active assignments.</p></div></div>
        <div className="class-list">{uniqueClasses(data.assignments).map(c=>{const rows=data.students.filter(s=>s.classId===c.class_id);const classSubjects=data.assignments.filter(a=>a.class_id===c.class_id);return <div className="class-card" key={c.class_id}><div className="class-card-top"><strong>{c.class_name}</strong><div className="class-card-badges"><span className="status">{rows.filter(s=>s.status==='active').length} active</span><span className={rows.filter(s=>s.parentDue>0&&s.status==='active').length>0?'status left':'pill'}>{rows.filter(s=>s.parentDue>0&&s.status==='active').length} owing</span></div></div><div className="subject-chips">{classSubjects.map(a=><span className="subject-chip" key={a.subject_id}>{a.subject}</span>)}</div></div>})}{!data.assignments.length&&<Empty text="No subjects are assigned for this term."/>}</div>
      </article>
      <article className="panel teacher-card">
        <TeacherPhoto data={data}/>
        <small className="eyebrow">Your profile</small>
        <h2>{data.teacher.name}</h2>
        <p className="muted">{data.teacher.title}</p>
        <div className="contact-lines">{data.teacher.phone_numbers.map(p=><span key={p}><Icon name="phone" size={14}/>{p}</span>)}{data.teacher.email&&<span><Icon name="user" size={14}/>{data.teacher.email}</span>}</div>
        <button type="button" className="profile-link-btn" onClick={()=>navigate('profile')}>View full profile</button>
      </article>
    </section>
  </>
}

function Students({data}:{data:TeacherPortalData}){const [search,setSearch]=useState(''),[classId,setClassId]=useState(''),[status,setStatus]=useState('');const rows=data.students.filter(s=>(!classId||s.classId===classId)&&(!status||s.status===status)&&`${s.name} ${s.admissionNumber}`.toLowerCase().includes(search.toLowerCase()));return <><Heading eyebrow="Class register" title="My students" copy="See active, owing and left students in your assigned classes."/><Filters search={search} setSearch={setSearch} classId={classId} setClassId={setClassId} classes={uniqueClasses(data.assignments)} status={status} setStatus={setStatus}/><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Student</th><th>Class</th><th>Status</th><th>Guardian</th><th>Community</th><th>Outstanding</th></tr></thead><tbody>{rows.map(s=><tr key={s.id} className={s.status==='left'?'left-row':s.parentDue>0?'owing-row':''}><td><strong>{s.name}</strong><small>{s.admissionNumber} · {s.gender}, {s.age}</small></td><td><span className="pill">{s.className}</span></td><td><Status student={s}/></td><td><strong>{s.guardian||'Not recorded'}</strong>{s.guardianPhones.length>0&&<small>{s.guardianPhones.join(', ')}</small>}</td><td>{s.community}</td><td><strong className={s.parentDue>0?'danger-text':'clear-text'}>{money(s.parentDue)}</strong>{s.oldDebt>0&&<small>Includes old debt: {money(s.oldDebt)}</small>}</td></tr>)}</tbody></table></div>{!rows.length&&<Empty text="No students match these filters."/>}</section></>}

function Results({data,reload}:{data:TeacherPortalData;reload:()=>Promise<void>}){
  const [assignmentId,setAssignmentId]=useState(data.assignments[0]?.subject_id||''),[drafts,setDrafts]=useState<Record<string,Draft>>({}),[saving,setSaving]=useState(''),[notice,setNotice]=useState('');const assignment=data.assignments.find(a=>a.subject_id===assignmentId);const students=data.students.filter(s=>s.classId===assignment?.class_id&&s.status==='active')
  function stored(student:string){const result=data.results.find(r=>r.student_id===student&&r.subject_id===assignmentId);return result?{ca:String(result.ca_score),exam:String(result.exam_score),published:result.published,expected:result.updated_at}:{ca:'',exam:'',published:false,expected:null}}
  function change(student:string,field:keyof Draft,value:string|boolean){const key=draftKey(student,assignmentId);setDrafts(d=>({...d,[key]:{...(d[key]??stored(student)),[field]:value}}))}
  async function save(student:string){const key=draftKey(student,assignmentId),d=drafts[key]??stored(student),ca=Number(d.ca),exam=Number(d.exam);if(d.ca===''||d.exam===''||!Number.isFinite(ca)||ca<0||ca>40||!Number.isFinite(exam)||exam<0||exam>60){setNotice('CA must be 0–40 and exam must be 0–60.');return}setSaving(student);setNotice('');try{await schoolRpc('teacher_save_result_checked',{p_student:student,p_period:data.period.id,p_subject:assignmentId,p_ca:ca,p_exam:exam,p_published:d.published,p_expected:d.expected});setDrafts(current=>{const next={...current};delete next[key];return next});await reload();setNotice('Result saved successfully.')}catch(e){setNotice(message(e))}finally{setSaving('')}}
  return <><Heading eyebrow="Academic records" title="Enter student results" copy="Enter CA over 40 and examination scores over 60 for subjects assigned to you."/><section className="panel result-toolbar"><label>Class and subject<select value={assignmentId} onChange={e=>{setAssignmentId(e.target.value);setNotice('')}}>{data.assignments.map(a=><option key={a.subject_id} value={a.subject_id}>{a.class_name} · {a.subject}</option>)}</select></label>{assignment&&<span><strong>{assignment.class_name}</strong><small>{students.length} active students</small></span>}</section>{notice&&<div className={notice.includes('successfully')?'success alert':'alert'}>{notice}</div>}<section className="panel table-panel"><div className="table-scroll"><table className="results-table"><thead><tr><th>Student</th><th>CA / 40</th><th>Exam / 60</th><th>Total</th><th>Publish</th><th></th></tr></thead><tbody>{students.map(s=>{const d=drafts[draftKey(s.id,assignmentId)]??stored(s.id),total=(Number(d.ca)||0)+(Number(d.exam)||0);return <tr key={s.id}><td><strong>{s.name}</strong><small>{s.admissionNumber}</small></td><td><input aria-label={`CA score for ${s.name}`} type="number" min="0" max="40" value={d.ca} onChange={e=>change(s.id,'ca',e.target.value)}/></td><td><input aria-label={`Exam score for ${s.name}`} type="number" min="0" max="60" value={d.exam} onChange={e=>change(s.id,'exam',e.target.value)}/></td><td><strong>{total}</strong></td><td><label className="check"><input type="checkbox" checked={d.published} onChange={e=>change(s.id,'published',e.target.checked)}/> <span>Published</span></label></td><td><button className="primary compact" disabled={saving===s.id} onClick={()=>void save(s.id)}>{saving===s.id?<><Spinner aria-hidden="true" /> Saving…</>:'Save'}</button></td></tr>})}</tbody></table></div>{!assignment&&<Empty text="No subject is assigned to you for this term."/>}{assignment&&!students.length&&<Empty text="There are no active students in this class."/>}</section></>}

function Guardians({data}:{data:TeacherPortalData}){const [search,setSearch]=useState('');const rows=data.students.filter(s=>`${s.name} ${s.guardian||''} ${s.guardianPhones.join(' ')}`.toLowerCase().includes(search.toLowerCase()));return <><Heading eyebrow="Family contacts" title="Student guardians" copy="Guardian details for students in your assigned classes."/><section className="panel filters"><input type="search" placeholder="Search student, guardian or phone" value={search} onChange={e=>setSearch(e.target.value)}/></section><section className="guardian-grid">{rows.map(s=><article className="panel guardian-card" key={s.id}><div className="guardian-icon"><Icon name="guardians"/></div><small>{s.className} · {s.admissionNumber}</small><h2>{s.guardian||'Guardian not recorded'}</h2><p>For <strong>{s.name}</strong></p>{s.guardianPhones.map(p=><span key={p}><Icon name="phone" size={15}/>{p}</span>)}{s.guardianEmail&&<a href={`mailto:${s.guardianEmail}`}>{s.guardianEmail}</a>}</article>)}</section>{!rows.length&&<section className="panel"><Empty text="No guardian records match your search."/></section>}</>}
function Profile({data}:{data:TeacherPortalData}){return <><Heading eyebrow="Account profile" title="My information" copy="Your staff information and current teaching assignments."/><section className="profile-grid"><article className="panel profile-main"><TeacherPhoto data={data}/><div><small className="eyebrow">Teaching staff</small><h2>{data.teacher.name}</h2><p>{data.teacher.title}</p></div></article><article className="panel detail-list"><h2>Contact and details</h2><div><small>Phone numbers</small><strong>{data.teacher.phone_numbers.join(', ')||'Not recorded'}</strong></div><div><small>Email</small><strong>{data.teacher.email||'Not recorded'}</strong></div><div><small>Age</small><strong>{data.teacher.age??'Not recorded'}</strong></div></article><article className="panel assignments"><h2>Current assignments</h2>{data.assignments.map(a=><div key={a.subject_id}><span className="pill">{a.class_name}</span><strong>{a.subject}</strong></div>)}{!data.assignments.length&&<Empty text="No assignments for this term."/>}</article></section></>}
function TeacherPhoto({data}:{data:TeacherPortalData}){const [url,setUrl]=useState('');useEffect(()=>{let alive=true;if(data.teacher.photo_path)void client().storage.from('staff-photos').createSignedUrl(data.teacher.photo_path,3600).then(({data:photo})=>{if(alive)setUrl(photo?.signedUrl??'')});return()=>{alive=false}},[data.teacher.photo_path]);return data.teacher.photo_path&&url?<img className="teacher-photo" src={url} alt={`${data.teacher.name}'s picture`}/>:<span className="teacher-photo empty"><Icon name="camera" size={30}/></span>}
function Heading({eyebrow,title,copy}:{eyebrow:string;title:string;copy:string}){return <header className="page-heading"><small className="eyebrow">{eyebrow}</small><h1>{title}</h1><p>{copy}</p></header>}
function Stat({icon,label,value,danger=false}:{icon:Parameters<typeof Icon>[0]['name'];label:string;value:number;danger?:boolean}){return <article className="stat"><span className={danger?'red':''}><Icon name={icon}/></span><div><small>{label}</small><strong className={danger?'danger-text':''}>{value}</strong></div></article>}
function Status({student}:{student:TeacherPortalStudent}){return <span className={`status ${student.status}`}>{student.status==='left'?'Left school':student.status}</span>}
function Empty({text}:{text:string}){return <div className="empty"><Icon name="book"/><p>{text}</p></div>}
function uniqueClasses(assignments:TeacherPortalAssignment[]){return [...new Map(assignments.map(a=>[a.class_id,{class_id:a.class_id,class_name:a.class_name}])).values()]}
function Filters({search,setSearch,classId,setClassId,classes,status,setStatus}:{search:string;setSearch:(v:string)=>void;classId:string;setClassId:(v:string)=>void;classes:{class_id:string;class_name:string}[];status:string;setStatus:(v:string)=>void}){return <section className="panel filters"><input type="search" placeholder="Search name or admission number" value={search} onChange={e=>setSearch(e.target.value)}/><select value={classId} onChange={e=>setClassId(e.target.value)}><option value="">All assigned classes</option>{classes.map(c=><option key={c.class_id} value={c.class_id}>{c.class_name}</option>)}</select><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="left">Left school</option><option value="graduated">Graduated</option></select></section>}
