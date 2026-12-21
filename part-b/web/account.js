const passwordInput=(name,label,mode)=>`<label>${label}<input type="password" name="${name}" required autocomplete="${mode}" minlength="12" maxlength="128"></label>`;
function accountForm(register) {
  const destination=returnRoute||'events';
  const action=register?'signup':'login';
  main.innerHTML=`<div class="account-layout"><section class="card auth">
    <p class="eyebrow">MUTIARA CONNECT</p>
    <h1>${register?'Create an account':'Welcome back'}</h1>
    <p>${register?'Register to reserve a place and track feedback.':'Sign in to view your passes and activity.'}</p>
    <form id="credentials">
    ${register?input('name','Full name','','minlength="2" maxlength="80" autocomplete="name"'):''}
    ${input('email','Email address','','type="email" autocomplete="username" maxlength="160"')}
    ${passwordInput('password',register?'Password (12–128 characters)':'Password',register?'new-password':'current-password')}
    ${register?passwordInput('repeat','Confirm password','new-password')+
      '<details><summary>Organizer setup</summary><label>One-time code (organizer only)<input name="setup" type="password" autocomplete="off" maxlength="100"></label></details>':''}
    ${submit(register?'Create account':'Sign in')}
    </form>${register?'':'<a class="text-link" href="#recover">Forgot password?</a>'}
    <p>${register?'Already a member?':'New to Mutiara Connect?'} <a class="text-link" href="#${register?'login':'signup'}/${esc(destination)}">${register?'Sign in':'Create account'}</a></p>
    </section><section class="auth-art"><div>${train}</div><h2>One account for every meeting</h2><p>Reserve a seat, find your QR pass and follow the committee’s response to your feedback.</p>
    <p>Student simulation. Use a unique password and fictional details. Email addresses are used as account names.</p></section></div>`;
  bindForm('credentials',async data=>{
    if(register&&data.password!==data.repeat) throw Error('The two passwords do not match.');
    delete data.repeat;
    if(data.setup)data.setup=data.setup.trim();
    await save(action,data,destination,register?'Your account is ready.':'Signed in.');
  });
}
function login(){accountForm(false);}
function signup(){accountForm(true);}
function account() {
  main.innerHTML=title('MY ACCOUNT',state.user.name,state.user.role+' · Member '+state.user.code)+
    `<div class="two"><section class="card auth"><h2>Change password</h2>
    <form id="password">${passwordInput('current','Current password','current-password')}
    ${passwordInput('next','New password (12–128 characters)','new-password')}
    ${passwordInput('repeat','Confirm new password','new-password')}
    ${submit('Change password and sign out')}</form></section>
    <div class="callout"><h2>Session details</h2><p>Signed in on ${format(state.user.since)} MYT.</p>
      <p>Sessions expire after 30 minutes without a request or 8 hours in total. Changing your password signs out every device.</p>
      <p>To request reviewer access, give the organizer your member code. Keep your password private.</p></div></div>`;
  accountOptions();
  bindForm('password',async data=>{
    if(data.next!==data.repeat)throw Error('The two passwords do not match.');
    await save('password',{current:data.current,next:data.next},'login/events','Password changed. Sign in again.');
    draft=null;
  });
}
function recoverAccess() {
  main.innerHTML=title('ACCOUNT ACCESS','Reset your password','Use the single-use code you saved in My account. Without a saved code, you cannot reset your password here.')+
    panel('recover',input('email','Email address','','type="email" autocomplete="username" maxlength="160"')+
    input('code','Recovery code','','autocomplete="off" minlength="40" maxlength="40"')+
    passwordInput('next','New password','new-password')+passwordInput('repeat','Confirm password','new-password')+
    submit('Reset and sign out all devices'))+button('login','Back to sign in',true);
  bindForm('recover',async data=>{
    if(data.next!==data.repeat)throw Error('The two passwords do not match.');
    delete data.repeat;
    await save('recover',data,'login','Password reset. Sign in with your new password.');
  });
}
function accountOptions() {
  main.insertAdjacentHTML('beforeend',`<div class="two account-options">
    <section class="card auth"><h2>Recovery code</h2><p>${state.user.hasCode?'A code is active. Generating another replaces it.':'Generate a code now to reset a forgotten password later.'} Changing your password invalidates the code.</p>
    <form id="issue">${passwordInput('current','Current password','current-password')}${submit('Generate single-use code')}</form>
    <div role="status" id="savedCode"></div></section>
    <section class="card auth"><h2>Email verification</h2>${state.user.verified?badge('Verified'):state.user.mailEnabled?`<p>Request a code at your account email. It expires in ten minutes.</p>
      <button id="sendCode" class="secondary">Send verification code</button>
      <form id="verify">${input('code','Verification code','','minlength="12" maxlength="12" autocomplete="one-time-code"')}${submit('Verify email')}</form>`:
      '<p>Email delivery is unavailable. Your email is used as a sign-in name only.</p>'}</section></div>`);
  bindForm('issue',async(data,form)=>{
    const result=await api('recovery-code',data);
    if(!form.isConnected)return;
    form.reset();
    $('#savedCode').innerHTML=`<p>Store this privately. It will only be displayed once.</p><code id="recoveryResult">${esc(result.code)}</code>`;
  });
  if(!$('#sendCode'))return;
  $('#sendCode').onclick=async ev=>{
    const btn=ev.currentTarget;btn.disabled=true;
    try {await api('verify-email',{});toast('Check your inbox for your verification code.');}
    catch(err){toast(err.message);}finally{btn.disabled=false;}
  };
  bindForm('verify',data=>save('verify-email',data,'account','Email verified.'));
}
