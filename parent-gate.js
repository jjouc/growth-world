'use strict';
// Local parent gate shared by the two independent applications.
window.ParentGate={
 valid(lock){return lock===null||!!(lock&&typeof lock==='object'&&!Array.isArray(lock)&&typeof lock.salt==='string'&&typeof lock.hash==='string'&&typeof lock.recoveryHash==='string'&&/^[a-f0-9]{32}$/.test(lock.salt)&&/^[a-f0-9]{64}$/.test(lock.hash)&&/^[a-f0-9]{64}$/.test(lock.recoveryHash));},
 create({getState,commit,dialog,formError}){
  let until=0,seal='',nextAction=null,pendingSetup=null,working=false,failures=0,retryAt=0;
  const hex=bytes=>[...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');
  const derive=async(text,salt)=>{const bytes=Uint8Array.from(salt.match(/../g),v=>parseInt(v,16));const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(text),'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes,iterations:150000},key,256)));};
  const isOpen=()=>!!getState()?.parentLock&&Date.now()<until&&seal===JSON.stringify(getState().parentLock);
  const grant=()=>{seal=JSON.stringify(getState().parentLock);until=Date.now()+5*60*1000;failures=0;retryAt=0;};
  const lock=()=>{until=0;seal='';pendingSetup=null;nextAction=null;};
  const requireParent=()=>{if(!isOpen())throw new Error('请先进入家长管理，输入 PIN 解锁后再操作。');};
  const pinFields=()=>'<label class="field">6 位家长 PIN<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="new-password" required></label><label class="field">再输入一次<input name="repeat" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="new-password" required></label>';
  function setup(){dialog('首次设置家长 PIN','<form id="parent-setup-form"><p class="small">由家长设置，保护商品上新、编辑和下架。两套程序各自保存 PIN。</p>'+pinFields()+'<div class="dialog-actions"><button type="button" class="secondary" data-close>稍后设置</button><button type="submit" class="primary">下一步</button></div></form><button class="secondary parent-backup" data-action="export">先导出备份</button>');}
  function enter(action){pendingSetup=null;nextAction=action;if(isOpen()){nextAction=null;action();return;}if(!getState().parentLock){setup();return;}dialog('家长 PIN 解锁','<form id="parent-pin-form"><p class="small">解锁后 5 分钟内可以管理商品，也可以随时手动锁定。</p><label class="field">6 位家长 PIN<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="current-password" required></label><div class="dialog-actions"><button type="button" class="secondary" data-close>取消</button><button type="submit" class="primary">解锁</button></div></form><div class="parent-options"><button class="secondary" data-action="export">导出备份</button><button class="secondary" data-parent-action="recover">忘记 PIN，使用恢复码</button></div>');}
  function finish(){grant();const action=nextAction;nextAction=null;pendingSetup=null;if(action)action();else{document.querySelector('#editor').close();}}
  const controls=()=>'<section class="setting-section parent-security"><h3>家长管理已解锁</h3><p class="small">商品上新、编辑和下架需要家长 PIN。5 分钟后自动锁定。</p><div class="parent-options"><button class="secondary" data-parent-action="lock">锁定家长管理</button><button class="secondary" data-parent-action="change">修改 PIN</button></div></section>';
  document.addEventListener('click',event=>{const b=event.target.closest('[data-parent-action]');if(!b)return;event.preventDefault();event.stopImmediatePropagation();if(working)return;const action=b.dataset.parentAction;
   if(action==='lock'){lock();document.querySelector('#editor').close();}
   if(action==='change'){if(!isOpen()){formError('请重新解锁家长管理。');return;}dialog('修改家长 PIN','<form id="parent-change-form">'+pinFields()+'<p class="small">原恢复码继续有效。</p><div class="dialog-actions"><button type="button" class="secondary" data-close>取消</button><button type="submit" class="primary">保存新 PIN</button></div></form>');}
   if(action==='recover'){dialog('使用恢复码重设 PIN','<form id="parent-recovery-form"><label class="field">设置 PIN 时保存的恢复码<input name="recovery" maxlength="40" autocomplete="off" required></label>'+pinFields()+'<p class="small">重设 PIN 不会清除任务、余额或兑换记录。</p><div class="dialog-actions"><button type="button" class="secondary" data-close>取消</button><button type="submit" class="primary">重设并解锁</button></div></form>');}
  },true);
  document.addEventListener('submit',async event=>{
   const form=event.target;if(!/^parent-(setup|confirm-setup|pin|change|recovery)-form$/.test(form.id))return;
   event.preventDefault();event.stopImmediatePropagation();if(working||!form.checkValidity())return;working=true;
   try{const data=new FormData(form),kind=form.id;const pin=data.get('pin');
    if(kind!=='parent-confirm-setup-form'&&!/^[0-9]{6}$/.test(pin))throw new Error('请输入 6 位数字 PIN。');
    if(['parent-setup-form','parent-change-form','parent-recovery-form'].includes(kind)&&pin!==data.get('repeat'))throw new Error('两次 PIN 不一致，请重新输入。');
    if(kind==='parent-setup-form'){
     if(getState().parentLock)throw new Error('已设置 PIN，请刷新后解锁。');const salt=hex(crypto.getRandomValues(new Uint8Array(16))),code=hex(crypto.getRandomValues(new Uint8Array(12))).toUpperCase();
     pendingSetup={salt,hash:await derive('pin:'+pin,salt),recoveryHash:await derive('recovery:'+code,salt)};
     dialog('保存家长恢复码','<form id="parent-confirm-setup-form"><p class="small">忘记 PIN 时，用这个恢复码重新设置。请由家长妥善保存，不给孩子。</p><code class="parent-recovery-code">'+code.match(/.{1,4}/g).join('-')+'</code><label class="parent-confirm"><input type="checkbox" name="saved" required>我已保存恢复码</label><div class="dialog-actions"><button type="button" class="secondary" data-close>取消</button><button type="submit" class="primary">保存 PIN 并进入</button></div></form>');return;
    }
    if(kind==='parent-confirm-setup-form'){
     if(!pendingSetup||!data.get('saved'))throw new Error('请先保存恢复码。');const record=pendingSetup;const ok=await commit(s=>{if(s.parentLock)throw new Error('已设置 PIN，请刷新后解锁。');s.parentLock=record;},'家长 PIN 已设置。');if(ok)finish();return;
    }
    const record=getState().parentLock,expected=JSON.stringify(record);if(!record)throw new Error('尚未设置 PIN。');
    if(kind==='parent-pin-form'||kind==='parent-recovery-form'){
     if(Date.now()<retryAt)throw new Error('输入次数较多，请稍等 30 秒后再试。');
     const recovery=String(data.get('recovery')||'').replace(/[\s-]/g,'').toUpperCase();
     const actual=await derive(kind==='parent-pin-form'?'pin:'+pin:'recovery:'+recovery,record.salt);
     if(actual!==(kind==='parent-pin-form'?record.hash:record.recoveryHash)){failures++;if(failures>=5){retryAt=Date.now()+30000;failures=0;}throw new Error(kind==='parent-pin-form'?'PIN 不正确，请重新输入。':'恢复码不正确，请核对。');}
     if(JSON.stringify(getState().parentLock)!==expected)throw new Error('PIN 已更新，请重新解锁。');
     if(kind==='parent-pin-form'){finish();return;}
    }
    if(kind==='parent-change-form')requireParent();const hash=await derive('pin:'+pin,record.salt);
    const ok=await commit(s=>{if(JSON.stringify(s.parentLock)!==expected)throw new Error('PIN 已更新，请刷新。');if(kind==='parent-change-form')requireParent();s.parentLock={...record,hash};},'家长 PIN 已更新。');if(ok)finish();
   }catch(error){formError(error.message);}finally{working=false;}
  },true);
  return {enter,requireParent,isOpen,controls,lock};
 }
};
