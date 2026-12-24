import {
  api, state, esc, money, num, fmtDate, titleCase, statusChip, empty, openModal, toast,
  navigate, requireBusiness, businessChooser, setCrumbs, setActiveNav,
} from './core.js?v=20261125-2';

const canWrite = () => state.role !== 'auditor';
const canManage = () => ['system_admin', 'institution_admin', 'business_admin'].includes(state.role);
const scopes = [
  ['trust_record.read', 'Trust Record'],
  ['documents.read', 'Source documents'],
  ['invoices.read', 'Invoices and receivables'],
  ['reconciliation.read', 'Reconciliation evidence'],
];

function head(title, sub, actions = '') {
  return `<div class="page-head"><div><p class="eyebrow">SME workspace</p><h1>${esc(title)}</h1><p class="sub">${sub}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
}

function downloadJson(filename, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function gettingStartedView(el) {
  setActiveNav('getting-started');
  setCrumbs([{ label: 'Trust Engine', href: '#/overview' }, { label: 'Getting started' }]);
  const businesses = (await api('/businesses?limit=100')).data;
  const selected = requireBusiness() || businesses[0] || null;
  let detail = null, docs = [], invoices = [], trust = null, grants = [];
  if (selected) {
    [detail, docs, invoices] = await Promise.all([
      api(`/businesses/${selected.id}`).then(r => r.data),
      api(`/documents?businessId=${selected.id}&limit=100`).then(r => r.data),
      api(`/invoices?businessId=${selected.id}&limit=100`).then(r => r.data),
    ]);
    try { trust = (await api(`/businesses/${selected.id}/trust-record`)).data; } catch (error) { if (error.status !== 404) throw error; }
    if (['business_admin','system_admin'].includes(state.role)) grants = await api(`/businesses/${selected.id}/access-grants`).then(r=>r.data).catch(()=>[]);
  }
  const profile = detail || {};
  const profileFields = ['legal_name','country_code','registration_number','tax_id','industry','address_line1','city','email'];
  const completed = profileFields.filter(k => String(profile[k] || '').trim()).length;
  const tasks = [
    { title: 'Register your business', detail: 'Create the legal business record that owns your evidence.', done: businesses.length > 0, href: '#/businesses' },
    { title: 'Complete the business profile', detail: 'Add registration, tax, industry, address and contact information.', done: completed >= 6, href: selected ? `#/businesses/${selected.id}` : '#/businesses' },
    { title: 'Upload commercial evidence', detail: 'Add invoices, purchase orders, contracts, delivery notes or statements.', done: docs.length > 0, href: selected ? `#/businesses/${selected.id}/documents` : '#/documents' },
    { title: 'Record and review receivables', detail: 'Create invoices from reviewed source evidence and manage due dates.', done: invoices.length > 0, href: '#/invoices' },
    { title: 'Issue a Trust Record', detail: 'Generate a versioned assessment from the evidence currently available.', done: Boolean(trust), href: selected ? `#/businesses/${selected.id}` : '#/trust' },
    { title: 'Control institution access', detail: 'Choose which institutions can see which parts of your business record.', done: grants.some(g=>g.status==='active' && (!g.expires_at || new Date(g.expires_at)>new Date())), href: '#/sharing' },
  ];
  const done = tasks.filter(t => t.done).length;
  el.innerHTML = `${head('Getting started', 'A guided route from business registration to a well-supported, shareable Trust Record.', '<a class="btn btn-primary" href="#/businesses">Business register</a>')}
    <div class="card pad section">
      <div class="section-head"><div><h2 style="font-size:19px">Your setup progress</h2><p class="small muted">${selected ? esc(selected.legal_name) : 'No business selected yet'}</p></div><strong>${done} / ${tasks.length} complete</strong></div>
      <div class="progress-track"><i style="width:${Math.round(done / tasks.length * 100)}%"></i></div>
      <p class="small muted" style="margin-top:8px">Progress is based on records currently saved in AFT. It does not mean an authority or financial institution has independently verified your business.</p>
    </div>
    <div class="card section">
      <div class="card-head"><h3>Recommended steps</h3><span class="small muted">Complete in order where possible</span></div>
      <div class="checklist-steps">
        ${tasks.map((t,i)=>`<div class="checklist-step"><div class="step-mark ${t.done?'done':''}">${t.done?'✓':String(i+1).padStart(2,'0')}</div><div class="step-copy"><b>${esc(t.title)}</b><p class="small muted">${esc(t.detail)}</p></div><div class="step-action">${t.done?'<span class="chip ok">Complete</span>':`<a class="btn btn-sm" href="${t.href}">Continue</a>`}</div></div>`).join('')}
      </div>
    </div>
    <div class="notice info section"><span><strong>Important:</strong> AFT organises and assesses evidence. Uploading a document or recording a payment does not independently prove that the document is genuine or that funds settled. Keep source records and review extracted fields before relying on them.</span></div>`;
}

export async function sharingView(el) {
  setActiveNav('sharing');
  setCrumbs([{ label: 'Trust Engine', href: '#/overview' }, { label: 'Data sharing' }]);
  if (state.org?.orgType === 'institution') {
    const requests = (await api('/businesses/access-requests')).data;
    el.innerHTML = `${head('Request SME data access','Submit a scoped request to a business. The business owner must approve it before your institution can read any records.')}
      <div class="card pad section"><form id="access-request-form">
        <label class="field"><span>Business record ID</span><input name="businessId" required minlength="26" maxlength="26" placeholder="Paste the 26-character AFT business ID"></label>
        <label class="field"><span>Purpose</span><input name="purpose" required maxlength="255" placeholder="e.g. Invoice finance assessment"></label>
        <div class="field"><span>Information requested</span><div class="scope-grid">${scopes.map(([v,l])=>`<label class="scope-option"><input type="checkbox" name="scopes" value="${v}" ${v==='trust_record.read'?'checked':''}><span>${esc(l)}</span></label>`).join('')}</div></div>
        <label class="field"><span>Requested access expiry (optional)</span><input type="date" name="expiresAt" min="${new Date().toISOString().slice(0,10)}"></label>
        <button class="btn btn-primary" type="submit">Send access request</button><div class="form-error" id="access-request-error" hidden></div>
      </form></div>
      <div class="card section"><div class="card-head"><h3>Your access requests</h3><span class="small muted">${requests.length} request(s)</span></div><div class="table-wrap"><table class="data"><thead><tr><th>Business</th><th>Purpose</th><th>Permissions</th><th>Status</th><th>Requested</th></tr></thead><tbody>${requests.length?requests.map(r=>{let ss=[];try{ss=Array.isArray(r.scopes)?r.scopes:JSON.parse(r.scopes||'[]')}catch{}return `<tr><td><div class="primary">${esc(r.business_name)}</div><div class="sub">${esc(r.country_code||'')}</div></td><td>${esc(r.purpose||'—')}</td><td class="small">${ss.map(x=>esc(scopes.find(s=>s[0]===x)?.[1]||x)).join(', ')}</td><td>${statusChip(r.status)}</td><td class="small muted">${fmtDate(r.created_at)}</td></tr>`}).join(''):`<tr><td colspan="5">${empty('No requests yet','Requests you submit will appear here with their current approval status.')}</td></tr>`}</tbody></table></div></div>
      <div class="notice info section"><span>Requests do not grant access automatically. Do not ask SMEs to send passwords, bank login credentials or unrelated personal data.</span></div>`;
    el.querySelector('#access-request-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget;const data=new FormData(form);const selected=data.getAll('scopes');const error=el.querySelector('#access-request-error');error.hidden=true;if(!selected.length){error.textContent='Select at least one information category.';error.hidden=false;return;}const button=form.querySelector('button');button.disabled=true;try{const expiry=data.get('expiresAt');await api(`/businesses/${data.get('businessId').trim()}/access-requests`,{method:'POST',body:{purpose:data.get('purpose'),scopes:selected,expiresAt:expiry?new Date(expiry+'T23:59:59.000Z').toISOString():null}});toast('Access request sent for SME approval.');navigate('#/sharing');}catch(e){error.textContent=e.message;error.hidden=false;}finally{button.disabled=false;}});
    return;
  }
  if (!['business_admin','system_admin'].includes(state.role)) { el.innerHTML = head('Data sharing','Only the business owner’s administrators can manage access grants.')+'<div class="notice warn">Your current role cannot change institution permissions.</div>'; return; }
  const business = requireBusiness();
  if (!business) return businessChooser(el, 'Choose the business whose information you want to share with a financial institution.');
  const [grants, institutions] = await Promise.all([
    api(`/businesses/${business.id}/access-grants`).then(r=>r.data),
    api('/businesses/institutions').then(r=>r.data),
  ]);
  const active = grants.filter(g => g.status === 'active' && (!g.expires_at || new Date(g.expires_at) > new Date()));
  const pending = grants.filter(g => g.status === 'pending');
  el.innerHTML = `${head('Data sharing', `You control which institutions can access ${esc(business.legal_name)} records. Access is limited to the scopes and expiry you choose.`, ['business_admin','system_admin'].includes(state.role)?'<button class="btn btn-primary" data-action="grant">Grant access</button>':'')}
    <div class="notice info section"><span><strong>Business record ID:</strong> <code>${esc(business.id)}</code> — share this ID with an institution so it can submit an access request.</span><button class="btn btn-sm" type="button" data-copy-business-id>Copy ID</button></div>
    <div class="grid k3 section">
      <div class="card kpi"><div class="label">Active grants</div><div class="value">${num(active.length)}</div><div class="foot">Currently valid permissions</div></div>
      <div class="card kpi"><div class="label">Pending requests</div><div class="value">${num(pending.length)}</div><div class="foot">Awaiting your decision</div></div>
      <div class="card kpi"><div class="label">Available institutions</div><div class="value">${num(institutions.length)}</div><div class="foot">Registered AFT institution workspaces</div></div>
    </div>
    <div class="card section">
      <div class="card-head"><h3>Institution access</h3><span class="small muted">Permission is not ownership</span></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Institution</th><th>Purpose</th><th>Permissions</th><th>Status</th><th>Expires</th><th></th></tr></thead><tbody>
      ${grants.length?grants.map(g=>{let ss=[];try{ss=Array.isArray(g.scopes)?g.scopes:JSON.parse(g.scopes||'[]')}catch{}return `<tr><td class="primary">${esc(g.institution_name||g.institution_org_id)}</td><td class="small">${esc(g.purpose||'Not stated')}</td><td class="small">${ss.map(s=>esc(scopes.find(x=>x[0]===s)?.[1]||s)).join(', ')||'—'}</td><td>${statusChip(g.status)}</td><td class="small muted">${g.expires_at?fmtDate(g.expires_at):'No expiry'}</td><td class="right">${g.status==='pending'?`<button class="btn btn-sm btn-primary" data-approve="${g.id}">Approve</button> <button class="btn btn-sm btn-danger" data-revoke="${g.id}">Decline</button>`:g.status==='active'? `<button class="btn btn-sm btn-danger" data-revoke="${g.id}">Revoke</button>`:''}</td></tr>`}).join(''):`<tr><td colspan="6">${empty('No access grants yet','When you grant an institution access, it will appear here with its exact permissions.')}</td></tr>`}
      </tbody></table></div>
    </div>
    <div class="notice info section"><span>Institutions can only read the data categories listed in a grant. Revoking a grant stops future access through AFT; it cannot recall copies or reports the recipient previously downloaded.</span></div>`;
  el.querySelector('[data-action="grant"]')?.addEventListener('click',()=>grantModal(business,institutions));
  el.querySelector('[data-copy-business-id]')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(business.id);toast('Business record ID copied.');}catch{toast('Select and copy the ID manually.','error');}});
  el.querySelectorAll('[data-approve]').forEach(b=>b.addEventListener('click',()=>updateGrant(b.dataset.approve,'active')));
  el.querySelectorAll('[data-revoke]').forEach(b=>b.addEventListener('click',()=>updateGrant(b.dataset.revoke,'revoked')));
}

function updateGrant(id,status) {
  openModal({title:status==='active'?'Approve institution access':'Revoke or decline access',subtitle:status==='active'?'The institution will be able to read only the approved categories.':'The institution will lose access through this grant.',submitLabel:status==='active'?'Approve access':'Confirm revocation',body:`<p class="small muted">This action will be recorded in the organisation audit trail.</p>`,onSubmit:async()=>{await api(`/businesses/access-grants/${id}`,{method:'PATCH',body:{status}});toast(status==='active'?'Access approved.':'Access revoked.');navigate('#/sharing');}});
}

function grantModal(business,institutions) {
  openModal({title:'Grant institution access',subtitle:'Choose the institution, purpose, permitted information and optional expiry.',submitLabel:'Grant access',wide:true,body:`<div class="form-grid">
    <label class="field span2"><span>Institution</span><select name="institutionOrgId" required><option value="">Select institution</option>${institutions.map(i=>`<option value="${esc(i.id)}">${esc(i.name)} · ${esc(i.country_code||'')}</option>`).join('')}</select></label>
    <label class="field span2"><span>Purpose</span><input name="purpose" maxlength="255" placeholder="e.g. Invoice financing assessment" required></label>
    <div class="field span2"><span>Information permitted</span><div class="scope-grid">${scopes.map(([v,l])=>`<label class="scope-option"><input type="checkbox" name="scopes" value="${v}" ${v==='trust_record.read'?'checked':''}><span>${esc(l)}</span></label>`).join('')}</div></div>
    <label class="field"><span>Access expires (optional)</span><input type="date" name="expiresAt" min="${new Date().toISOString().slice(0,10)}"></label>
  </div><p class="small muted">Grant only the minimum access required. You can revoke access later.</p>`,onSubmit:async fd=>{const selected=fd.getAll('scopes');if(!selected.length)throw new Error('Select at least one information category.');const expiry=fd.get('expiresAt');await api(`/businesses/${business.id}/access-grants`,{method:'POST',body:{institutionOrgId:fd.get('institutionOrgId'),purpose:fd.get('purpose'),scopes:selected,expiresAt:expiry?new Date(expiry+'T23:59:59.000Z').toISOString():null}});toast('Institution access granted.');navigate('#/sharing');}});
}

export async function teamView(el) {
  setActiveNav('team');
  setCrumbs([{label:'Trust Engine',href:'#/overview'},{label:'Team'}]);
  if(!canManage()){el.innerHTML=head('Team','Only organisation administrators can manage team access.')+'<div class="notice warn">Your role is read-only for team administration.</div>';return;}
  const users=(await api('/auth/users')).data;
  const roleChoices=state.org?.orgType==='platform'?['institution_admin','institution_analyst','business_admin','business_user','auditor']:state.org?.orgType==='business'?['business_admin','business_user','auditor']:['institution_admin','institution_analyst','auditor'];
  const inviteRoles=state.role==='system_admin'?['system_admin',...roleChoices]:roleChoices;
  el.innerHTML=`${head('Team access','Invite colleagues, assign the least-privileged role they need and disable accounts when access is no longer appropriate.','<button class="btn btn-primary" data-action="invite">Invite teammate</button>')}
    <div class="card section"><div class="card-head"><h3>Organisation members</h3><span class="small muted">${users.length} account(s)</span></div><div class="table-wrap"><table class="data"><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>${users.map(u=>`<tr><td><div class="primary">${esc(u.full_name)}</div><div class="sub">${esc(u.email)}</div></td><td>${esc(titleCase(u.role))}</td><td>${statusChip(u.status)}</td><td class="small muted">${u.last_login_at?fmtDate(u.last_login_at):'Never'}</td><td class="right">${u.id===state.user?.id?'You':u.status==='invited'?'Invitation pending':`<button class="btn-link" data-role-user="${u.id}" data-role="${u.role}">Change role</button> <button class="btn-link" data-user="${u.id}" data-status="${u.status}">${u.status==='active'?'Disable':'Re-enable'}</button>`}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="notice info section"><span>Invitations create a one-time activation link that expires after 48 hours. This workspace does not currently send invitation emails automatically; share the generated link with the intended teammate using a secure channel.</span></div>`;
  el.querySelector('[data-action="invite"]')?.addEventListener('click',()=>inviteModal(inviteRoles));
  el.querySelectorAll('[data-role-user]').forEach(b=>b.addEventListener('click',()=>setUserRole(b.dataset.roleUser,b.dataset.role,roleChoices)));
  el.querySelectorAll('[data-user]').forEach(b=>b.addEventListener('click',()=>toggleUser(b.dataset.user,b.dataset.status==='active'?'disabled':'active')));
}

function inviteModal(roleChoices=['business_user','business_admin','auditor']) {
  openModal({title:'Invite a teammate',subtitle:'The invited person will set their own password through a single-use activation link.',submitLabel:'Create invitation',body:`<div class="form-grid"><label class="field span2"><span>Full name</span><input name="fullName" required maxlength="255"></label><label class="field span2"><span>Work email</span><input name="email" type="email" required maxlength="255"></label><label class="field span2"><span>Role</span><select name="role">${roleChoices.map(role=>`<option value="${role}">${esc(titleCase(role))}</option>`).join('')}</select></label></div>`,onSubmit:async fd=>{const result=(await api('/auth/invitations',{method:'POST',body:Object.fromEntries(fd.entries())})).data;openModal({title:'Invitation created',subtitle:'Copy this link and send it to the invited person. It is shown only once.',body:`<label class="field"><span>Activation link · expires ${fmtDate(result.expiresAt)}</span><input id="invite-link" readonly value="${esc(result.activationUrl)}"></label><p class="small muted">Do not post this link publicly. Anyone holding it can activate the invited account.</p>`,footer:'<button class="btn btn-primary" type="button" data-copy-invite>Copy activation link</button>',onSubmit:null});document.querySelector('[data-copy-invite]')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(result.activationUrl);toast('Activation link copied.');}catch{document.getElementById('invite-link')?.select();toast('Select and copy the link manually.');}});return false;}});
}

function setUserRole(id,currentRole,roleChoices) {
  openModal({title:'Change team role',subtitle:'Assign only the permissions needed for this person’s work.',submitLabel:'Update role',body:`<label class="field"><span>Role</span><select name="role">${roleChoices.map(role=>`<option value="${role}" ${role===currentRole?'selected':''}>${esc(titleCase(role))}</option>`).join('')}</select></label>`,onSubmit:async fd=>{await api(`/auth/users/${id}`,{method:'PATCH',body:{role:fd.get('role')}});toast('Team role updated.');navigate('#/team');}});
}

function toggleUser(id,status) {
  openModal({title:status==='disabled'?'Disable account':'Re-enable account',submitLabel:status==='disabled'?'Disable':'Re-enable',body:'<p class="small muted">The change is recorded in the audit trail. Disabled users cannot sign in.</p>',onSubmit:async()=>{await api(`/auth/users/${id}`,{method:'PATCH',body:{status}});toast('Team access updated.');navigate('#/team');}});
}

export async function accountView(el) {
  setActiveNav('account');
  setCrumbs([{label:'Trust Engine',href:'#/overview'},{label:'Account & data'}]);
  const businesses=(await api('/businesses?limit=100')).data;
  el.innerHTML=`${head('Account & data','Change your password or export the business information your organisation can currently access.')}
    <div class="grid split section">
      <div class="card pad"><h2 style="font-size:20px;margin-bottom:6px">Change password</h2><p class="small muted" style="margin-bottom:16px">Use a unique passphrase of at least 12 characters. Other active sessions will be signed out.</p><form id="password-form"><label class="field"><span>Current password</span><input name="currentPassword" type="password" autocomplete="current-password" required></label><label class="field"><span>New password</span><input name="newPassword" type="password" minlength="12" autocomplete="new-password" required></label><label class="field"><span>Confirm new password</span><input name="confirmPassword" type="password" minlength="12" autocomplete="new-password" required></label><button class="btn btn-primary" type="submit">Update password</button><div class="form-error" id="password-error" hidden></div></form></div>
      <div class="card pad"><h2 style="font-size:20px;margin-bottom:6px">Export organisation data</h2><p class="small muted" style="margin-bottom:16px">Download JSON copies of accessible business profiles, invoice records, document metadata, counterparties and transaction records. Original uploaded files and secrets are not included.</p><button class="btn btn-primary" data-action="export">Prepare data export</button><p class="small muted" style="margin-top:12px">Export is limited to records your current account can read.</p></div>
    </div>
    <div class="notice warn section"><span>Account deletion and permanent data erasure are not offered in this screen. Those actions require a verified request, retention checks, legal review and a controlled deletion process; disabling a user is not the same as deleting their audit history.</span></div>`;
  el.querySelector('#password-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button');const error=el.querySelector('#password-error');error.hidden=true;if(form.newPassword.value!==form.confirmPassword.value){error.textContent='New passwords do not match.';error.hidden=false;return;}button.disabled=true;try{await api('/auth/password',{method:'POST',body:{currentPassword:form.currentPassword.value,newPassword:form.newPassword.value}});toast('Password changed. Other sessions have been revoked.');form.reset();}catch(e){error.textContent=e.message;error.hidden=false;}finally{button.disabled=false;}});
  el.querySelector('[data-action="export"]').addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;button.textContent='Preparing export…';try{const records=[];for(const b of businesses){const [profile,docs,invoices,counterparties,transactions]=await Promise.all([api(`/businesses/${b.id}`).then(r=>r.data),api(`/documents?businessId=${b.id}&limit=100`).then(r=>r.data),api(`/invoices?businessId=${b.id}&limit=100`).then(r=>r.data),api(`/counterparties?businessId=${b.id}`).then(r=>r.data),api(`/transactions?businessId=${b.id}&limit=100`).then(r=>r.data).catch(()=>[])]);records.push({business:profile,documents:docs,invoices,counterparties,transactions});}downloadJson(`aft-data-export-${new Date().toISOString().slice(0,10)}.json`,{exported_at:new Date().toISOString(),organisation:state.org?.name,records});toast('Data export prepared.');}catch(e){toast(`Export incomplete: ${e.message}`,'error');}finally{button.disabled=false;button.textContent='Prepare data export';}});
}


export function editBusinessProfile(business) {
  openModal({title:'Edit business profile',subtitle:'Changes are versioned in the business history and may reduce an existing verification status until reassessed.',submitLabel:'Save profile',wide:true,body:`<div class="form-grid">
    <label class="field span2"><span>Legal name</span><input name="legalName" required maxlength="255" value="${esc(business.legal_name)}"></label>
    <label class="field"><span>Trading name</span><input name="tradingName" maxlength="255" value="${esc(business.trading_name||'')}"></label>
    <label class="field"><span>Registration number</span><input name="registrationNumber" maxlength="120" value="${esc(business.registration_number||'')}"></label>
    <label class="field"><span>Tax ID</span><input name="taxId" maxlength="120" value="${esc(business.tax_id||'')}"></label>
    <label class="field"><span>Industry</span><input name="industry" maxlength="120" value="${esc(business.industry||'')}"></label>
    <label class="field"><span>City</span><input name="city" maxlength="120" value="${esc(business.city||'')}"></label>
    <label class="field"><span>Region</span><input name="region" maxlength="120" value="${esc(business.region||'')}"></label>
    <label class="field span2"><span>Address</span><input name="addressLine1" maxlength="255" value="${esc(business.address_line1||'')}"></label>
    <label class="field"><span>Contact email</span><input name="email" type="email" maxlength="255" value="${esc(business.email||'')}"></label>
    <label class="field"><span>Phone</span><input name="phone" maxlength="64" value="${esc(business.phone||'')}"></label>
    <label class="field span2"><span>Website</span><input name="website" maxlength="255" value="${esc(business.website||'')}"></label>
  </div><p class="small muted">Do not enter personal identity numbers or sensitive personal data in the business profile.</p>`,onSubmit:async fd=>{const body=Object.fromEntries([...fd.entries()].map(([k,v])=>[k,String(v).trim()||null]));await api(`/businesses/${business.id}`,{method:'PATCH',body});toast('Business profile updated.');navigate(`#/businesses/${business.id}`);}});
}

export async function receivablesView(el) {
  setActiveNav('receivables');
  setCrumbs([{label:'Trust Engine',href:'#/overview'},{label:'Receivables'}]);
  const business=requireBusiness();
  if(!business)return businessChooser(el,'Choose a business to review its outstanding invoices and due dates.');
  const invoices=(await api(`/invoices?businessId=${business.id}&limit=100`)).data;
  const today=new Date();today.setHours(0,0,0,0);
  const outstanding=invoices.filter(i=>Number(i.balance_due)>0 && !['cancelled','draft','disputed'].includes(i.status));
  const overdue=outstanding.filter(i=>i.due_date && new Date(i.due_date)<today);
  const currencyGroups={};for(const i of outstanding){const c=i.currency_code||'RWF';currencyGroups[c]=(currencyGroups[c]||0)+Number(i.balance_due||0);}
  const totals=Object.entries(currencyGroups).map(([c,v])=>`<div class="stat-line"><span>Outstanding · ${esc(c)}</span><b>${money(v,c)}</b></div>`).join('');
  el.innerHTML=`${head('Receivables',`Track unpaid invoices, due dates and overdue balances for ${esc(business.legal_name)}.`,'<a class="btn" href="#/invoices">All invoices</a>')}
    <div class="grid k3 section"><div class="card kpi"><div class="label">Open invoices</div><div class="value">${num(outstanding.length)}</div><div class="foot">Excludes drafts and cancelled invoices</div></div><div class="card kpi"><div class="label">Overdue invoices</div><div class="value">${num(overdue.length)}</div><div class="foot">Based on due date and current date</div></div><div class="card kpi"><div class="label">Outstanding by currency</div>${totals||'<div class="value">—</div>'}<div class="foot">Currencies are not combined</div></div></div>
    <div class="card section"><div class="card-head"><h3>Receivables ledger</h3><span class="small muted">${invoices.length} invoice(s)</span></div><div class="table-wrap"><table class="data"><thead><tr><th>Invoice</th><th>Counterparty</th><th>Issue date</th><th>Due date</th><th>Outstanding</th><th>Status</th><th></th></tr></thead><tbody>${invoices.length?invoices.map(i=>`<tr><td class="primary">${esc(i.invoice_number)}</td><td>${esc(i.counterparty_name||'—')}</td><td class="small muted">${fmtDate(i.issue_date)}</td><td class="small ${i.due_date&&new Date(i.due_date)<today&&Number(i.balance_due)>0?'text-danger':'muted'}">${fmtDate(i.due_date)}</td><td class="num">${money(i.balance_due,i.currency_code)}</td><td>${statusChip(i.status)}</td><td class="right">${canWrite()? `<button class="btn-link" data-edit-invoice="${i.id}">Update</button>`:''}</td></tr>`).join(''):`<tr><td colspan="7">${empty('No invoices yet','Record invoices to start tracking receivables.')}</td></tr>`}</tbody></table></div></div>
    <div class="notice info section"><span>Outstanding amounts are calculated from payment records saved in AFT. Manually entered payments are not bank-confirmed unless corroborated by imported transaction evidence and reconciliation.</span></div>`;
  el.querySelectorAll('[data-edit-invoice]').forEach(b=>b.addEventListener('click',()=>editReceivable(invoices.find(i=>i.id===b.dataset.editInvoice))));
}

function editReceivable(invoice) {
  openModal({title:`Update invoice ${invoice.invoice_number}`,subtitle:'Adjust its due date or administrative status. Record payments separately so the receivable balance remains evidence-based.',submitLabel:'Save changes',body:`<div class="form-grid"><label class="field"><span>Due date</span><input name="dueDate" type="date" value="${String(invoice.due_date||'').slice(0,10)}"></label><label class="field"><span>Status</span><select name="status">${['draft','issued','overdue','disputed','cancelled'].map(s=>`<option value="${s}" ${invoice.status===s?'selected':''}>${titleCase(s)}</option>`).join('')}</select></label><label class="field span2"><span>Description</span><input name="description" maxlength="500" value="${esc(invoice.description||'')}"></label></div><p class="small muted">Do not mark an invoice as paid here. Use the payment-record workflow and reconcile evidence.</p>`,onSubmit:async fd=>{await api(`/invoices/${invoice.id}`,{method:'PATCH',body:{dueDate:fd.get('dueDate')||undefined,status:fd.get('status'),description:fd.get('description')||''}});toast('Receivable updated.');navigate('#/receivables');}});
}

export async function createDraftInvoiceFromDocument(doc,businessId) {
  const fields=Object.fromEntries((doc.fields||[]).map(f=>[f.field_name,f.normalized_value??f.field_value]));
  const invoiceNumber=String(fields.invoice_number||'').trim();
  const issueDate=String(fields.issue_date||'').slice(0,10);
  const total=Number(String(fields.total_amount||'').replace(/[^0-9.-]/g,''));
  const currency=String(fields.currency||'').toUpperCase();
  const validDate=/^\d{4}-\d{2}-\d{2}$/.test(issueDate);
  if(!invoiceNumber||!validDate||!Number.isFinite(total)||total<=0||! /^[A-Z]{3}$/.test(currency)) {
    toast('A draft cannot be created yet. Review the invoice number, issue date, total amount and currency fields first.','error');
    return;
  }
  const counterparties=(await api(`/counterparties?businessId=${businessId}`)).data;
  openModal({title:'Create draft from extracted invoice',subtitle:'Review every value before saving. Extraction is not verification; the invoice will remain a draft.',submitLabel:'Create draft invoice',wide:true,body:`<div class="notice info"><span>Source document: ${esc(doc.original_filename)}. The source file remains attached to the invoice.</span></div><div class="form-grid" style="margin-top:12px">
    <label class="field"><span>Invoice number</span><input name="invoiceNumber" required value="${esc(invoiceNumber)}"></label>
    <label class="field"><span>Counterparty</span><select name="counterpartyId"><option value="">Not linked</option>${counterparties.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Issue date</span><input name="issueDate" type="date" required value="${issueDate}"></label>
    <label class="field"><span>Due date</span><input name="dueDate" type="date" value="${/^\d{4}-\d{2}-\d{2}$/.test(String(fields.due_date||''))?String(fields.due_date):''}"></label>
    <label class="field"><span>Currency</span><input name="currency" maxlength="3" required value="${esc(currency)}"></label>
    <label class="field"><span>Total amount</span><input name="totalAmount" type="number" min="0.01" step="0.01" required value="${total}"></label>
    <label class="field"><span>Subtotal</span><input name="subtotal" type="number" min="0" step="0.01" value="${Number(fields.subtotal)||''}"></label>
    <label class="field"><span>Tax amount</span><input name="taxAmount" type="number" min="0" step="0.01" value="${Number(fields.tax_amount)||''}"></label>
    <label class="field"><span>Purchase order</span><input name="poNumber" value="${esc(fields.po_number||'')}"></label>
    <label class="field span2"><span>Description / extraction note</span><input name="description" maxlength="500" value="Draft created from ${esc(doc.original_filename)}"></label>
  </div><p class="small muted">Supplier and buyer names extracted from the document are shown in the source fields; link the correct counterparty above. Line items are not inferred by the current extraction engine and must be entered separately if required.</p>`,onSubmit:async fd=>{const body={businessId,invoiceNumber:fd.get('invoiceNumber').trim(),counterpartyId:fd.get('counterpartyId')||null,issueDate:fd.get('issueDate'),dueDate:fd.get('dueDate')||null,currency:fd.get('currency').trim().toUpperCase(),totalAmount:Number(fd.get('totalAmount')),subtotal:fd.get('subtotal')?Number(fd.get('subtotal')):undefined,taxAmount:fd.get('taxAmount')?Number(fd.get('taxAmount')):undefined,poNumber:fd.get('poNumber')||null,description:fd.get('description')||null,documentId:doc.id,status:'draft'};await api('/invoices',{method:'POST',body});toast('Draft invoice created and linked to the source document.');navigate('#/invoices');}});
}
