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
    </form>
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
  bindForm('password',async data=>{
    if(data.next!==data.repeat)throw Error('The two passwords do not match.');
    await save('password',{current:data.current,next:data.next},'login/events','Password changed. Sign in again.');
    draft=null;
  });
}
